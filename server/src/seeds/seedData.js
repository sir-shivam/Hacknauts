import bcrypt from 'bcryptjs';
import {
  DONATION_CONDITIONS,
  ITEM_TYPES,
  REQUIREMENT_STATUS,
  URGENCY_LEVELS,
  USER_ROLES
} from '../constants/index.js';
import {
  Allocation,
  AllocationBatch,
  AuditLog,
  CollectionCentre,
  Delivery,
  Donation,
  IdempotencyKey,
  Inventory,
  InventoryLedger,
  Requirement,
  Shelter,
  User
} from '../models/index.js';
import { addDonationStock } from '../services/inventoryService.js';
import { recordAudit } from '../services/auditService.js';
import { runInTransaction } from '../services/transactionService.js';

export async function seedDemoDatabase({ clearExisting = true } = {}) {
  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'ReliefLoop@2026';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  if (clearExisting) {
    await Promise.all([
      User.deleteMany({}),
      CollectionCentre.deleteMany({}),
      Shelter.deleteMany({}),
      Donation.deleteMany({}),
      Inventory.deleteMany({}),
      Requirement.deleteMany({}),
      AllocationBatch.deleteMany({}),
      Allocation.deleteMany({}),
      Delivery.deleteMany({}),
      InventoryLedger.deleteMany({}),
      AuditLog.deleteMany({}),
      IdempotencyKey.deleteMany({})
    ]);
  }

  // 1. Seed Users (1 ADMIN, 2 COORDINATOR, 3 SHELTER, 4 VOLUNTEER)
  const users = await User.insertMany([
    {
      name: 'Ananya Sharma (Demo Admin)',
      email: 'admin@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.ADMIN,
      phone: '+91-90000-00001'
    },
    {
      name: 'Vikram Nair (Demo Coordinator C001)',
      email: 'coord.c001@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.COORDINATOR,
      assignedCentreId: 'C001',
      phone: '+91-90000-00002'
    },
    {
      name: 'Meera Iyer (Demo Coordinator C002)',
      email: 'coord.c002@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.COORDINATOR,
      assignedCentreId: 'C002',
      phone: '+91-90000-00003'
    },
    {
      name: 'Rohan Verma (Demo Shelter S001)',
      email: 'shelter.s001@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.SHELTER,
      assignedShelterId: 'S001',
      phone: '+91-90000-00004'
    },
    {
      name: 'Kavita Joshi (Demo Shelter S002)',
      email: 'shelter.s002@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.SHELTER,
      assignedShelterId: 'S002',
      phone: '+91-90000-00005'
    },
    {
      name: 'Farhan Ali (Demo Shelter S003)',
      email: 'shelter.s003@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.SHELTER,
      assignedShelterId: 'S003',
      phone: '+91-90000-00006'
    },
    {
      name: 'Aarav Patel (Demo Volunteer 1)',
      email: 'volunteer1@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.VOLUNTEER,
      phone: '+91-90000-00007'
    },
    {
      name: 'Priya Menon (Demo Volunteer 2)',
      email: 'volunteer2@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.VOLUNTEER,
      phone: '+91-90000-00008'
    },
    {
      name: 'Kabir Das (Demo Volunteer 3)',
      email: 'volunteer3@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.VOLUNTEER,
      phone: '+91-90000-00009'
    },
    {
      name: 'Neha Kulkarni (Demo Volunteer 4)',
      email: 'volunteer4@reliefloop.demo',
      passwordHash,
      role: USER_ROLES.VOLUNTEER,
      phone: '+91-90000-00010'
    }
  ]);

  const adminUser = users[0];
  const coord1 = users[1];
  const coord2 = users[2];
  const shelterUser1 = users[3];
  const shelterUser2 = users[4];
  const shelterUser3 = users[5];

  // 2. Seed Collection Centres (fictional demo locations)
  await CollectionCentre.insertMany([
    {
      centreId: 'C001',
      name: 'North Sector Relief Depot (Demo)',
      address: '14 Ring Road, Demo North Zone',
      location: { lat: 28.6915, lng: 77.2111 },
      managerId: coord1._id,
      isActive: true
    },
    {
      centreId: 'C002',
      name: 'Central Civic Hub (Demo)',
      address: '42 Station Square, Demo Central Zone',
      location: { lat: 28.6328, lng: 77.2197 },
      managerId: coord2._id,
      isActive: true
    },
    {
      centreId: 'C003',
      name: 'East Riverside Warehouse (Demo)',
      address: '88 Riverbank Avenue, Demo East Zone',
      location: { lat: 28.6139, lng: 77.289 },
      managerId: adminUser._id,
      isActive: true
    }
  ]);

  // 3. Seed Shelters (fictional demo locations)
  await Shelter.insertMany([
    {
      shelterId: 'S001',
      name: 'Yamuna Night Shelter (Demo)',
      address: 'Plot 5, Demo Old Bridge Road',
      location: { lat: 28.6692, lng: 77.2295 },
      capacity: 150,
      currentOccupancy: 138,
      contactId: shelterUser1._id,
      isActive: true
    },
    {
      shelterId: 'S002',
      name: 'Subhash Nagar Winter Camp (Demo)',
      address: 'Sector 9 Community Hall, Demo West',
      location: { lat: 28.6415, lng: 77.1235 },
      capacity: 180,
      currentOccupancy: 152,
      contactId: shelterUser2._id,
      isActive: true
    },
    {
      shelterId: 'S003',
      name: 'Okhla Transit Shelter (Demo)',
      address: 'Block C Shed, Demo South Zone',
      location: { lat: 28.545, lng: 77.2732 },
      capacity: 120,
      currentOccupancy: 84,
      contactId: shelterUser3._id,
      isActive: true
    }
  ]);

  // 4. Seed Donations & Inventory via transaction so invariants + ledgers match
  const stockMatrix = [
    { centreId: 'C001', itemType: ITEM_TYPES.BLANKET, quantity: 150, actor: coord1._id },
    { centreId: 'C001', itemType: ITEM_TYPES.JACKET, quantity: 80, actor: coord1._id },
    { centreId: 'C001', itemType: ITEM_TYPES.THERMAL, quantity: 40, actor: coord1._id },
    { centreId: 'C001', itemType: ITEM_TYPES.KIT, quantity: 30, actor: coord1._id },

    { centreId: 'C002', itemType: ITEM_TYPES.BLANKET, quantity: 100, actor: coord2._id },
    { centreId: 'C002', itemType: ITEM_TYPES.JACKET, quantity: 120, actor: coord2._id },
    { centreId: 'C002', itemType: ITEM_TYPES.THERMAL, quantity: 50, actor: coord2._id },
    { centreId: 'C002', itemType: ITEM_TYPES.KIT, quantity: 20, actor: coord2._id },

    { centreId: 'C003', itemType: ITEM_TYPES.BLANKET, quantity: 50, actor: adminUser._id },
    { centreId: 'C003', itemType: ITEM_TYPES.JACKET, quantity: 40, actor: adminUser._id },
    { centreId: 'C003', itemType: ITEM_TYPES.THERMAL, quantity: 70, actor: adminUser._id },
    { centreId: 'C003', itemType: ITEM_TYPES.KIT, quantity: 25, actor: adminUser._id }
  ];

  await runInTransaction(async (session) => {
    for (const row of stockMatrix) {
      const [donation] = await Donation.create(
        [
          {
            centreId: row.centreId,
            itemType: row.itemType,
            quantity: row.quantity,
            donorName: 'Winter Relief Seed Drive (Demo)',
            condition: DONATION_CONDITIONS.NEW,
            notes: 'Initial seeded stock',
            createdBy: row.actor
          }
        ],
        { session }
      );

      await addDonationStock(
        {
          centreId: row.centreId,
          itemType: row.itemType,
          quantity: row.quantity,
          referenceId: donation._id,
          actorId: row.actor,
          note: 'Initial seeded inventory'
        },
        session
      );

      await recordAudit(
        {
          eventType: 'DONATION_RECORDED',
          entityType: 'DONATION',
          entityId: donation._id,
          quantity: row.quantity,
          actorId: row.actor,
          metadata: { centreId: row.centreId, itemType: row.itemType }
        },
        session
      );
    }
  });

  // 5. Seed Shelter Requirements (Part J scenario)
  const now = Date.now();
  const requirements = await Requirement.insertMany([
    {
      shelterId: 'S001',
      itemType: ITEM_TYPES.BLANKET,
      requestedQuantity: 100,
      urgency: URGENCY_LEVELS.CRITICAL,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: shelterUser1._id,
      neededByDate: new Date(now + 6 * 3600 * 1000),
      notes: 'Cold wave surge at night shelter'
    },
    {
      shelterId: 'S002',
      itemType: ITEM_TYPES.BLANKET,
      requestedQuantity: 120,
      urgency: URGENCY_LEVELS.HIGH,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: shelterUser2._id,
      neededByDate: new Date(now + 12 * 3600 * 1000),
      notes: 'Additional families arrived'
    },
    {
      shelterId: 'S003',
      itemType: ITEM_TYPES.BLANKET,
      requestedQuantity: 80,
      urgency: URGENCY_LEVELS.MEDIUM,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: shelterUser3._id,
      neededByDate: new Date(now + 24 * 3600 * 1000),
      notes: 'Buffer stock replenishment'
    },
    {
      shelterId: 'S001',
      itemType: ITEM_TYPES.JACKET,
      requestedQuantity: 40,
      urgency: URGENCY_LEVELS.HIGH,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: shelterUser1._id,
      neededByDate: new Date(now + 10 * 3600 * 1000),
      notes: 'Winter jackets for outdoor shift workers'
    },
    {
      shelterId: 'S002',
      itemType: ITEM_TYPES.THERMAL,
      requestedQuantity: 35,
      urgency: URGENCY_LEVELS.CRITICAL,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: shelterUser2._id,
      neededByDate: new Date(now + 4 * 3600 * 1000),
      notes: 'Thermal wear for elderly and children'
    }
  ]);

  return {
    demoPassword,
    usersCount: users.length,
    requirementsCount: requirements.length
  };
}
