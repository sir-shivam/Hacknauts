import crypto from 'node:crypto';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { connectDatabase } from '../config/database.js';
import { ITEM_TYPES, REQUIREMENT_STATUS, URGENCY_LEVELS, USER_ROLES } from '../constants/index.js';
import {
  Allocation,
  AllocationBatch,
  CollectionCentre,
  Delivery,
  Inventory,
  Requirement,
  Shelter,
  User
} from '../models/index.js';
import bcrypt from 'bcryptjs';
import { addDonationStock } from '../services/inventoryService.js';
import { runInTransaction } from '../services/transactionService.js';

dotenv.config();

async function run() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'verify-concurrency-secret';

  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();
  await connectDatabase(uri);

  const app = createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const hash = await bcrypt.hash('DemoPass123!', 10);
    const admin = await User.create({
      name: 'Concurrency Admin',
      email: 'conc-admin@reliefloop.demo',
      passwordHash: hash,
      role: USER_ROLES.ADMIN
    });

    await CollectionCentre.create({
      centreId: 'C001',
      name: 'Centre A',
      address: 'Demo Address',
      isActive: true
    });
    await Shelter.create({
      shelterId: 'S001',
      name: 'Shelter A',
      address: 'Demo Address',
      isActive: true
    });

    await runInTransaction(async (session) => {
      await addDonationStock(
        {
          centreId: 'C001',
          itemType: ITEM_TYPES.BLANKET,
          quantity: 100,
          referenceId: 'SEED-100',
          actorId: admin._id
        },
        session
      );
    });

    const req1 = await Requirement.create({
      shelterId: 'S001',
      itemType: ITEM_TYPES.BLANKET,
      requestedQuantity: 150,
      urgency: URGENCY_LEVELS.CRITICAL,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: admin._id
    });

    const batch = await AllocationBatch.create({
      createdBy: admin._id,
      totalAllocations: 2,
      totalQuantity: 140
    });

    const [alloc1, alloc2] = await Allocation.insertMany([
      {
        batchId: batch._id,
        requirementId: req1._id,
        centreId: 'C001',
        shelterId: 'S001',
        itemType: ITEM_TYPES.BLANKET,
        quantity: 70,
        priorityRank: 1,
        reason: 'Concurrent test allocation 1'
      },
      {
        batchId: batch._id,
        requirementId: req1._id,
        centreId: 'C001',
        shelterId: 'S001',
        itemType: ITEM_TYPES.BLANKET,
        quantity: 70,
        priorityRank: 2,
        reason: 'Concurrent test allocation 2'
      }
    ]);

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'conc-admin@reliefloop.demo', password: 'DemoPass123!' })
    });
    const loginJson = await loginRes.json();
    const token = loginJson.data.token;

    // Fire two concurrent 70-unit approval requests against 100 available blankets
    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/allocations/${alloc1._id}/approve`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': crypto.randomUUID()
        }
      }),
      fetch(`${baseUrl}/allocations/${alloc2._id}/approve`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': crypto.randomUUID()
        }
      })
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    const invAfter = await Inventory.findOne({ centreId: 'C001', itemType: ITEM_TYPES.BLANKET }).lean();
    const deliveriesCount = await Delivery.countDocuments({});

    console.log('Concurrent approval HTTP statuses:', statuses);
    console.log('Inventory after race:', {
      total: invAfter.totalQuantity,
      available: invAfter.availableQuantity,
      reserved: invAfter.reservedQuantity
    });
    console.log('Deliveries created:', deliveriesCount);

    if (statuses[0] !== 200 || statuses[1] !== 409) {
      throw new Error(`Expected [200, 409], got ${JSON.stringify(statuses)}`);
    }
    if (invAfter.availableQuantity !== 30 || invAfter.reservedQuantity !== 70 || deliveriesCount !== 1) {
      throw new Error('Inventory or delivery count mismatch after concurrent approval!');
    }

    console.log('PASS: Zero over-allocation under simultaneous requests.');
  } finally {
    server.close();
    await mongoose.disconnect();
    await replSet.stop();
  }
}

run().catch((err) => {
  console.error('Concurrency verification failed:', err);
  process.exit(1);
});
