import {
  ALLOCATION_STATUS,
  DELIVERY_STATUS,
  REQUIREMENT_STATUS,
  URGENCY_LEVELS
} from '../constants/index.js';
import {
  Allocation,
  AuditLog,
  CollectionCentre,
  Delivery,
  Donation,
  Inventory,
  Requirement,
  Shelter
} from '../models/index.js';

export async function getAdminDashboard() {
  const [
    inventories,
    requirements,
    allocations,
    deliveries,
    recentAudit,
    centresCount,
    sheltersCount
  ] = await Promise.all([
    Inventory.find().lean(),
    Requirement.find().lean(),
    Allocation.find().lean(),
    Delivery.find().lean(),
    AuditLog.find().sort({ timestamp: -1 }).limit(12).populate('actorId', 'name email role').lean(),
    CollectionCentre.countDocuments({ isActive: true }),
    Shelter.countDocuments({ isActive: true })
  ]);

  const totals = inventories.reduce(
    (acc, inv) => {
      acc.totalQuantity += inv.totalQuantity;
      acc.availableQuantity += inv.availableQuantity;
      acc.reservedQuantity += inv.reservedQuantity;
      acc.inTransitQuantity += inv.inTransitQuantity;
      acc.deliveredQuantity += inv.deliveredQuantity;
      return acc;
    },
    {
      totalQuantity: 0,
      availableQuantity: 0,
      reservedQuantity: 0,
      inTransitQuantity: 0,
      deliveredQuantity: 0
    }
  );

  const byItemType = {};
  for (const inv of inventories) {
    if (!byItemType[inv.itemType]) {
      byItemType[inv.itemType] = {
        totalQuantity: 0,
        availableQuantity: 0,
        reservedQuantity: 0,
        inTransitQuantity: 0,
        deliveredQuantity: 0
      };
    }
    byItemType[inv.itemType].totalQuantity += inv.totalQuantity;
    byItemType[inv.itemType].availableQuantity += inv.availableQuantity;
    byItemType[inv.itemType].reservedQuantity += inv.reservedQuantity;
    byItemType[inv.itemType].inTransitQuantity += inv.inTransitQuantity;
    byItemType[inv.itemType].deliveredQuantity += inv.deliveredQuantity;
  }

  const activeRequirements = requirements.filter((r) => r.status !== REQUIREMENT_STATUS.MET);
  const criticalRequirements = activeRequirements.filter((r) => r.urgency === URGENCY_LEVELS.CRITICAL);

  return {
    kpis: {
      centresCount,
      sheltersCount,
      inventoryTotals: totals,
      activeRequirementsCount: activeRequirements.length,
      criticalRequirementsCount: criticalRequirements.length,
      proposedAllocationsCount: allocations.filter((a) => a.status === ALLOCATION_STATUS.PROPOSED).length,
      reservedAllocationsCount: allocations.filter((a) => a.status === ALLOCATION_STATUS.RESERVED).length,
      availableDeliveriesCount: deliveries.filter((d) => d.status === DELIVERY_STATUS.AVAILABLE).length,
      inTransitDeliveriesCount: deliveries.filter((d) =>
        [DELIVERY_STATUS.PICKED_UP, DELIVERY_STATUS.IN_TRANSIT].includes(d.status)
      ).length,
      completedDeliveriesCount: deliveries.filter((d) => d.status === DELIVERY_STATUS.DELIVERED).length
    },
    stockByItemType: byItemType,
    inventories,
    recentActivity: recentAudit
  };
}

export async function getCoordinatorDashboard(centreId) {
  const [inventories, donations, allocations, deliveries, requirements] = await Promise.all([
    Inventory.find({ centreId }).lean(),
    Donation.find({ centreId }).sort({ receivedAt: -1 }).limit(10).lean(),
    Allocation.find({ centreId }).sort({ createdAt: -1 }).limit(25).lean(),
    Delivery.find({ centreId }).sort({ createdAt: -1 }).limit(25).lean(),
    Requirement.find({ status: { $ne: REQUIREMENT_STATUS.MET } }).lean()
  ]);

  return {
    centreId,
    inventories,
    recentDonations: donations,
    proposedAllocationsCount: allocations.filter((a) => a.status === ALLOCATION_STATUS.PROPOSED).length,
    pendingPickupsCount: deliveries.filter((d) =>
      [DELIVERY_STATUS.AVAILABLE, DELIVERY_STATUS.ASSIGNED].includes(d.status)
    ).length,
    inTransitCount: deliveries.filter((d) =>
      [DELIVERY_STATUS.PICKED_UP, DELIVERY_STATUS.IN_TRANSIT].includes(d.status)
    ).length,
    activeRequirementsCount: requirements.length,
    deliveries,
    allocations
  };
}

export async function getShelterDashboard(shelterId) {
  const [shelter, requirements, allocations, deliveries] = await Promise.all([
    Shelter.findOne({ shelterId }).lean(),
    Requirement.find({ shelterId }).sort({ createdAt: -1 }).lean(),
    Allocation.find({ shelterId }).sort({ createdAt: -1 }).lean(),
    Delivery.find({ shelterId }).sort({ createdAt: -1 }).lean()
  ]);

  return {
    shelterId,
    shelter,
    requirements,
    allocations,
    deliveries,
    awaitingReceiptCount: deliveries.filter((d) => d.status === DELIVERY_STATUS.IN_TRANSIT).length
  };
}

export async function getVolunteerDashboard(volunteerId) {
  const [availableDeliveries, myDeliveries] = await Promise.all([
    Delivery.find({ status: DELIVERY_STATUS.AVAILABLE }).sort({ createdAt: -1 }).lean(),
    Delivery.find({ volunteerId }).sort({ updatedAt: -1 }).lean()
  ]);

  return {
    availableCount: availableDeliveries.length,
    activeCount: myDeliveries.filter((d) =>
      [DELIVERY_STATUS.ASSIGNED, DELIVERY_STATUS.PICKED_UP, DELIVERY_STATUS.IN_TRANSIT].includes(d.status)
    ).length,
    completedCount: myDeliveries.filter((d) => d.status === DELIVERY_STATUS.DELIVERED).length,
    availableDeliveries,
    myDeliveries
  };
}
