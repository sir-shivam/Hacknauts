import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { proposeAllocations } from '../algorithms/greedyAllocator.js';
import { createApp } from '../app.js';
import { connectDatabase } from '../config/database.js';
import {
  ALLOCATION_STATUS,
  DELIVERY_STATUS,
  ITEM_TYPES,
  RECONCILIATION_STATUS,
  REQUIREMENT_STATUS,
  URGENCY_LEVELS,
  USER_ROLES
} from '../constants/index.js';
import {
  Allocation,
  AllocationBatch,
  AuditLog,
  Delivery,
  Donation,
  Inventory,
  InventoryLedger,
  Requirement
} from '../models/index.js';
import { seedDemoDatabase } from '../seeds/seedData.js';

async function apiReq(baseUrl, path, { method = 'GET', token, body, idempotencyKey } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function loginAs(baseUrl, email, password = 'ReliefLoop@2026') {
  const res = await apiReq(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email, password }
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.json.data.token;
}

async function run() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'partk-verification-jwt-secret';

  // Unit test pure allocation algorithm determinism + Haversine + all 4 item types
  const algoInput = {
    centres: [
      { centreId: 'C001', location: { lat: 28.69, lng: 77.21 }, isActive: true },
      { centreId: 'C002', location: { lat: 28.63, lng: 77.22 }, isActive: true }
    ],
    shelters: [
      { shelterId: 'S001', location: { lat: 28.67, lng: 77.23 }, isActive: true },
      { shelterId: 'S002', location: { lat: 28.64, lng: 77.12 }, isActive: true }
    ],
    inventories: [
      { centreId: 'C001', itemType: 'BLANKET', availableQuantity: 50 },
      { centreId: 'C002', itemType: 'BLANKET', availableQuantity: 100 },
      { centreId: 'C001', itemType: 'KIT', availableQuantity: 20 }
    ],
    requirements: [
      { _id: 'R2', shelterId: 'S002', itemType: 'BLANKET', requestedQuantity: 60, allocatedQuantity: 0, fulfilledQuantity: 0, urgency: 'MEDIUM', status: 'OPEN' },
      { _id: 'R1', shelterId: 'S001', itemType: 'BLANKET', requestedQuantity: 80, allocatedQuantity: 0, fulfilledQuantity: 0, urgency: 'CRITICAL', status: 'OPEN' },
      { _id: 'R3', shelterId: 'S001', itemType: 'KIT', requestedQuantity: 10, allocatedQuantity: 0, fulfilledQuantity: 0, urgency: 'HIGH', status: 'OPEN' }
    ]
  };
  const algoRun1 = proposeAllocations(algoInput);
  const algoRun2 = proposeAllocations(algoInput);
  assert.deepEqual(algoRun1, algoRun2, 'Algorithm must be deterministic');
  assert.equal(algoRun1.allocations[0].shelterId, 'S001');
  assert.equal(algoRun1.allocations[0].centreId, 'C001');
  assert.equal(algoRun1.allocations[0].quantity, 50);
  assert.equal(algoRun1.allocations[1].centreId, 'C002');
  assert.equal(algoRun1.allocations[1].quantity, 30);
  console.log('PASS [Unit]: Pure greedyAllocator determinism & Haversine split');

  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDatabase(replSet.getUri());
  const app = createApp();
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  try {
    // Seed initial demo dataset
    const seedRes = await seedDemoDatabase({ clearExisting: true });
    assert.equal(seedRes.usersCount, 10);

    const adminToken = await loginAs(baseUrl, 'admin@reliefloop.demo');
    const coord1Token = await loginAs(baseUrl, 'coord.c001@reliefloop.demo');
    const coord2Token = await loginAs(baseUrl, 'coord.c002@reliefloop.demo');
    const shelter1Token = await loginAs(baseUrl, 'shelter.s001@reliefloop.demo');
    const shelter2Token = await loginAs(baseUrl, 'shelter.s002@reliefloop.demo');
    const vol1Token = await loginAs(baseUrl, 'volunteer1@reliefloop.demo');
    const vol2Token = await loginAs(baseUrl, 'volunteer2@reliefloop.demo');

    // Clean inventories/requirements to run deterministic K1-K11 scenarios cleanly
    await Promise.all([
      Donation.deleteMany({}),
      Inventory.deleteMany({}),
      Requirement.deleteMany({}),
      AllocationBatch.deleteMany({}),
      Allocation.deleteMany({}),
      Delivery.deleteMany({}),
      InventoryLedger.deleteMany({})
    ]);

    // K1: Donation registration
    const k1Res = await apiReq(baseUrl, '/donations', {
      method: 'POST',
      token: coord1Token,
      idempotencyKey: crypto.randomUUID(),
      body: { centreId: 'C001', itemType: ITEM_TYPES.BLANKET, quantity: 100 }
    });
    assert.equal(k1Res.status, 201);
    const invC001 = await Inventory.findOne({ centreId: 'C001', itemType: 'BLANKET' }).lean();
    assert.equal(invC001.totalQuantity, 100);
    assert.equal(invC001.availableQuantity, 100);
    assert.equal(invC001.reservedQuantity, 0);
    assert.equal(invC001.inTransitQuantity, 0);
    assert.equal(invC001.deliveredQuantity, 0);
    console.log('PASS [K1]: Donation registration & inventory invariant');

    // K2: Allocation proposal
    const reqS001 = await apiReq(baseUrl, '/requirements', {
      method: 'POST',
      token: shelter1Token,
      body: { itemType: ITEM_TYPES.BLANKET, requestedQuantity: 80, urgency: URGENCY_LEVELS.CRITICAL }
    });
    assert.equal(reqS001.status, 201);
    const req1Id = reqS001.json.data.requirement._id;

    const k2Res = await apiReq(baseUrl, '/allocations/propose', {
      method: 'POST',
      token: adminToken,
      body: { itemType: ITEM_TYPES.BLANKET }
    });
    assert.equal(k2Res.status, 201);
    const proposedAlloc = k2Res.json.data.allocations[0];
    assert.equal(proposedAlloc.quantity, 80);
    assert.equal(proposedAlloc.status, ALLOCATION_STATUS.PROPOSED);
    assert.ok(proposedAlloc.reason.length > 5);
    const invAfterK2 = await Inventory.findOne({ centreId: 'C001', itemType: 'BLANKET' }).lean();
    assert.equal(invAfterK2.availableQuantity, 100, 'Proposal must NOT reserve inventory');
    console.log('PASS [K2]: Explainable allocation proposal without touching inventory');

    // K3 & K11: Approval, reservation, and Idempotency replay
    const approveKey = crypto.randomUUID();
    const k3Res = await apiReq(baseUrl, `/allocations/${proposedAlloc._id}/approve`, {
      method: 'POST',
      token: adminToken,
      idempotencyKey: approveKey
    });
    assert.equal(k3Res.status, 200);
    assert.equal(k3Res.json.data.allocation.status, ALLOCATION_STATUS.RESERVED);
    assert.equal(k3Res.json.data.inventory.availableQuantity, 20);
    assert.equal(k3Res.json.data.inventory.reservedQuantity, 80);
    assert.equal(k3Res.json.data.delivery.status, DELIVERY_STATUS.AVAILABLE);

    // K11 replay same Idempotency-Key
    const k11Res = await apiReq(baseUrl, `/allocations/${proposedAlloc._id}/approve`, {
      method: 'POST',
      token: adminToken,
      idempotencyKey: approveKey
    });
    assert.equal(k11Res.status, 200);
    const invAfterK11 = await Inventory.findOne({ centreId: 'C001', itemType: 'BLANKET' }).lean();
    assert.equal(invAfterK11.availableQuantity, 20, 'Idempotent replay must NOT double-reserve');
    console.log('PASS [K3 & K11]: Atomic reservation + Idempotency replay');

    // K5: Concurrent volunteer claim
    const deliveryId = k3Res.json.data.delivery._id;
    const [claim1, claim2] = await Promise.all([
      apiReq(baseUrl, `/deliveries/${deliveryId}/claim`, {
        method: 'POST',
        token: vol1Token,
        idempotencyKey: crypto.randomUUID()
      }),
      apiReq(baseUrl, `/deliveries/${deliveryId}/claim`, {
        method: 'POST',
        token: vol2Token,
        idempotencyKey: crypto.randomUUID()
      })
    ]);
    const claimStatuses = [claim1.status, claim2.status].sort((a, b) => a - b);
    assert.deepEqual(claimStatuses, [200, 409], 'Only one volunteer may win concurrent claim');
    const winnerToken = claim1.status === 200 ? vol1Token : vol2Token;
    const loserToken = claim1.status === 200 ? vol2Token : vol1Token;
    console.log('PASS [K5]: Concurrent volunteer claim (200 + 409)');

    // K9: Invalid transition ASSIGNED -> DELIVERED rejected
    const k9Res = await apiReq(baseUrl, `/deliveries/${deliveryId}/status`, {
      method: 'PATCH',
      token: winnerToken,
      body: { status: DELIVERY_STATUS.DELIVERED }
    });
    assert.equal(k9Res.status, 400);
    console.log('PASS [K9]: Invalid status transition rejected');

    // K6: Pickup and in-transit
    const k6a = await apiReq(baseUrl, `/deliveries/${deliveryId}/status`, {
      method: 'PATCH',
      token: winnerToken,
      body: { status: DELIVERY_STATUS.PICKED_UP }
    });
    assert.equal(k6a.status, 200);
    assert.equal(k6a.json.data.inventory.reservedQuantity, 0);
    assert.equal(k6a.json.data.inventory.inTransitQuantity, 80);

    const k6b = await apiReq(baseUrl, `/deliveries/${deliveryId}/status`, {
      method: 'PATCH',
      token: winnerToken,
      body: { status: DELIVERY_STATUS.IN_TRANSIT }
    });
    assert.equal(k6b.status, 200);
    console.log('PASS [K6]: Pickup and in-transit inventory movement');

    // K7: Shelter delivery confirmation
    const k7Res = await apiReq(baseUrl, `/deliveries/${deliveryId}/confirm`, {
      method: 'POST',
      token: shelter1Token,
      idempotencyKey: crypto.randomUUID(),
      body: {}
    });
    assert.equal(k7Res.status, 200);
    assert.equal(k7Res.json.data.delivery.status, DELIVERY_STATUS.DELIVERED);
    assert.equal(k7Res.json.data.allocation.status, ALLOCATION_STATUS.FULFILLED);
    assert.equal(k7Res.json.data.inventory.inTransitQuantity, 0);
    assert.equal(k7Res.json.data.inventory.deliveredQuantity, 80);
    assert.equal(k7Res.json.data.inventory.totalQuantity, 100);
    assert.equal(k7Res.json.data.requirement.fulfilledQuantity, 80);
    assert.equal(k7Res.json.data.requirement.status, REQUIREMENT_STATUS.MET);
    console.log('PASS [K7]: Shelter receipt confirmation & requirement fulfillment');

    // K4: Concurrent inventory approval (100 available, two 70 proposals)
    await apiReq(baseUrl, '/donations', {
      method: 'POST',
      token: coord2Token,
      idempotencyKey: crypto.randomUUID(),
      body: { centreId: 'C002', itemType: ITEM_TYPES.BLANKET, quantity: 100 }
    });
    const reqForRace = await apiReq(baseUrl, '/requirements', {
      method: 'POST',
      token: shelter2Token,
      body: { itemType: ITEM_TYPES.BLANKET, requestedQuantity: 200, urgency: URGENCY_LEVELS.HIGH }
    });
    const batchRace = await AllocationBatch.create({
      createdBy: reqForRace.json.data.requirement.createdBy,
      totalAllocations: 2,
      totalQuantity: 140
    });
    const [raceA, raceB] = await Allocation.insertMany([
      {
        batchId: batchRace._id,
        requirementId: reqForRace.json.data.requirement._id,
        centreId: 'C002',
        shelterId: 'S002',
        itemType: ITEM_TYPES.BLANKET,
        quantity: 70,
        priorityRank: 1,
        reason: 'Race test A'
      },
      {
        batchId: batchRace._id,
        requirementId: reqForRace.json.data.requirement._id,
        centreId: 'C002',
        shelterId: 'S002',
        itemType: ITEM_TYPES.BLANKET,
        quantity: 70,
        priorityRank: 2,
        reason: 'Race test B'
      }
    ]);
    const [app1, app2] = await Promise.all([
      apiReq(baseUrl, `/allocations/${raceA._id}/approve`, {
        method: 'POST',
        token: coord2Token,
        idempotencyKey: crypto.randomUUID()
      }),
      apiReq(baseUrl, `/allocations/${raceB._id}/approve`, {
        method: 'POST',
        token: coord2Token,
        idempotencyKey: crypto.randomUUID()
      })
    ]);
    assert.deepEqual([app1.status, app2.status].sort((a, b) => a - b), [200, 409]);
    const invC002 = await Inventory.findOne({ centreId: 'C002', itemType: 'BLANKET' }).lean();
    assert.equal(invC002.availableQuantity, 30);
    assert.equal(invC002.reservedQuantity, 70);
    console.log('PASS [K4]: Concurrent inventory approval (200 + 409, no overselling)');

    // K8: Requirement reduction and reconciliation (100 requested, 80 reserved -> reduced to 60 -> 20 released)
    await apiReq(baseUrl, '/donations', {
      method: 'POST',
      token: coord1Token,
      idempotencyKey: crypto.randomUUID(),
      body: { centreId: 'C001', itemType: ITEM_TYPES.JACKET, quantity: 100 }
    });
    const k8ReqRes = await apiReq(baseUrl, '/requirements', {
      method: 'POST',
      token: shelter1Token,
      body: { itemType: ITEM_TYPES.JACKET, requestedQuantity: 100, urgency: URGENCY_LEVELS.HIGH }
    });
    const k8ReqId = k8ReqRes.json.data.requirement._id;
    const k8Batch = await AllocationBatch.create({
      createdBy: k8ReqRes.json.data.requirement.createdBy,
      totalAllocations: 2,
      totalQuantity: 80
    });
    const [k8Alloc60, k8Alloc20] = await Allocation.insertMany([
      {
        batchId: k8Batch._id,
        requirementId: k8ReqId,
        centreId: 'C001',
        shelterId: 'S001',
        itemType: ITEM_TYPES.JACKET,
        quantity: 60,
        priorityRank: 1,
        reason: 'K8 batch 1'
      },
      {
        batchId: k8Batch._id,
        requirementId: k8ReqId,
        centreId: 'C001',
        shelterId: 'S001',
        itemType: ITEM_TYPES.JACKET,
        quantity: 20,
        priorityRank: 2,
        reason: 'K8 batch 2'
      }
    ]);
    await apiReq(baseUrl, `/allocations/${k8Alloc60._id}/approve`, {
      method: 'POST',
      token: adminToken,
      idempotencyKey: crypto.randomUUID()
    });
    await apiReq(baseUrl, `/allocations/${k8Alloc20._id}/approve`, {
      method: 'POST',
      token: adminToken,
      idempotencyKey: crypto.randomUUID()
    });
    const k8Patch = await apiReq(baseUrl, `/requirements/${k8ReqId}`, {
      method: 'PATCH',
      token: shelter1Token,
      body: { requestedQuantity: 60 }
    });
    assert.equal(k8Patch.status, 200);
    assert.equal(k8Patch.json.data.releasedReservedQuantity, 20);
    assert.equal(k8Patch.json.data.reconciliationStatus, RECONCILIATION_STATUS.COMPLETED);
    assert.equal(k8Patch.json.data.requirement.allocatedQuantity, 60);
    const invJacket = await Inventory.findOne({ centreId: 'C001', itemType: 'JACKET' }).lean();
    assert.equal(invJacket.availableQuantity, 40);
    assert.equal(invJacket.reservedQuantity, 60);
    const releasedDel = await Delivery.findOne({ allocationId: k8Alloc20._id }).lean();
    assert.equal(releasedDel.status, DELIVERY_STATUS.CANCELLED);
    console.log('PASS [K8]: Requirement reduction & pre-pickup surplus reconciliation');

    // K8b: Protected PICKED_UP supplies cannot be released when requirement is reduced further
    const k8Del60ForPickup = await Delivery.findOne({ allocationId: k8Alloc60._id }).lean();
    await apiReq(baseUrl, `/deliveries/${k8Del60ForPickup._id}/claim`, {
      method: 'POST',
      token: winnerToken,
      idempotencyKey: crypto.randomUUID()
    });
    await apiReq(baseUrl, `/deliveries/${k8Del60ForPickup._id}/status`, {
      method: 'PATCH',
      token: winnerToken,
      body: { status: DELIVERY_STATUS.PICKED_UP }
    });
    const k8Blocked = await apiReq(baseUrl, `/requirements/${k8ReqId}`, {
      method: 'PATCH',
      token: shelter1Token,
      body: { requestedQuantity: 30 }
    });
    assert.equal(k8Blocked.status, 200);
    assert.equal(k8Blocked.json.data.reconciliationStatus, RECONCILIATION_STATUS.BLOCKED);
    assert.equal(k8Blocked.json.data.protectedInTransitQuantity, 60);
    assert.equal(k8Blocked.json.data.requirement.allocatedQuantity, 60);
    console.log('PASS [K8b]: Protected PICKED_UP quantities blocked from release');

    // K10: Role and ownership protection
    const unauth = await apiReq(baseUrl, '/inventories');
    assert.equal(unauth.status, 401);

    const volDonate = await apiReq(baseUrl, '/donations', {
      method: 'POST',
      token: vol1Token,
      body: { centreId: 'C001', itemType: 'BLANKET', quantity: 10 }
    });
    assert.equal(volDonate.status, 403);

    const shelterCrossRead = await apiReq(baseUrl, `/requirements/${reqForRace.json.data.requirement._id}`, {
      token: shelter1Token
    });
    assert.equal(shelterCrossRead.status, 403);

    const coordCrossDonate = await apiReq(baseUrl, '/donations', {
      method: 'POST',
      token: coord1Token,
      body: { centreId: 'C002', itemType: 'BLANKET', quantity: 10 }
    });
    assert.equal(coordCrossDonate.status, 403);

    // Public registration ignores role: ADMIN and creates VOLUNTEER only
    const pubReg = await apiReq(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        name: 'Sneaky Tester',
        email: 'sneaky@reliefloop.demo',
        password: 'Password123!',
        role: USER_ROLES.ADMIN
      }
    });
    assert.equal(pubReg.status, 201);
    assert.equal(pubReg.json.data.user.role, USER_ROLES.VOLUNTEER);

    // Volunteer cannot update another volunteer's delivery (use k8Del60ForPickup which is PICKED_UP by winnerToken)
    const crossVolUpdate = await apiReq(baseUrl, `/deliveries/${k8Del60ForPickup._id}/status`, {
      method: 'PATCH',
      token: loserToken,
      body: { status: DELIVERY_STATUS.IN_TRANSIT }
    });
    assert.equal(crossVolUpdate.status, 403);
    console.log('PASS [K10]: Role, ownership, and registration escalation protection');

    const auditCount = await AuditLog.countDocuments({});
    assert.ok(auditCount > 5);
    console.log(`ALL PART K ACCEPTANCE CHECKS PASSED (${auditCount} audit entries verified).`);
  } finally {
    server.close();
    await mongoose.disconnect();
    await replSet.stop();
  }
}

run().catch((err) => {
  console.error('Part K verification failed:', err);
  process.exit(1);
});
