import { proposeAllocations } from '../algorithms/greedyAllocator.js';
import {
  ALLOCATION_STATUS,
  BATCH_STATUS,
  DELIVERY_STATUS,
  REQUIREMENT_STATUS,
  USER_ROLES
} from '../constants/index.js';
import {
  Allocation,
  AllocationBatch,
  CollectionCentre,
  Delivery,
  Inventory,
  Requirement,
  Shelter
} from '../models/index.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';
import { recordAudit } from './auditService.js';
import { releaseReservedStock, reserveStockAtomic } from './inventoryService.js';
import { computeRequirementStatus } from './requirementService.js';
import { runInTransaction } from './transactionService.js';

async function syncBatchStatus(batchId, session) {
  const allocations = await Allocation.find({ batchId }).select('status').session(session);
  if (!allocations.length) return;
  const anyProposed = allocations.some((a) => a.status === ALLOCATION_STATUS.PROPOSED);
  const anyProcessed = allocations.some((a) => a.status !== ALLOCATION_STATUS.PROPOSED);

  let nextStatus = BATCH_STATUS.GENERATED;
  if (!anyProposed) {
    nextStatus = BATCH_STATUS.PROCESSED;
  } else if (anyProcessed) {
    nextStatus = BATCH_STATUS.PARTIALLY_PROCESSED;
  }

  await AllocationBatch.findByIdAndUpdate(
    batchId,
    { $set: { batchStatus: nextStatus } },
    { session }
  );
}

export async function generateAllocationProposals({ user, filters = {}, requestId = null }) {
  const centreFilter =
    user.role === USER_ROLES.COORDINATOR
      ? { isActive: true, centreId: user.assignedCentreId }
      : { isActive: true };

  if (user.role === USER_ROLES.COORDINATOR && !user.assignedCentreId) {
    throw forbidden('Coordinator account is missing assignedCentreId.');
  }

  const [centres, shelters, inventories, requirements] = await Promise.all([
    CollectionCentre.find(centreFilter).lean(),
    Shelter.find({ isActive: true }).lean(),
    Inventory.find(
      user.role === USER_ROLES.COORDINATOR
        ? { centreId: user.assignedCentreId, availableQuantity: { $gt: 0 } }
        : { availableQuantity: { $gt: 0 } }
    ).lean(),
    Requirement.find({
      status: { $in: [REQUIREMENT_STATUS.OPEN, REQUIREMENT_STATUS.PARTIAL, REQUIREMENT_STATUS.REDUCED] }
    }).lean()
  ]);

  const effectiveFilters = {
    itemTypes: filters.itemType
      ? [filters.itemType]
      : filters.itemTypes || [],
    urgencyLevels: filters.urgencyLevels || [],
    centreIds:
      user.role === USER_ROLES.COORDINATOR ? [user.assignedCentreId] : undefined
  };

  const result = proposeAllocations({
    centres,
    inventories,
    shelters,
    requirements,
    filters: effectiveFilters
  });

  return runInTransaction(async (session) => {
    const [batch] = await AllocationBatch.create(
      [
        {
          createdBy: user._id,
          strategy: result.strategy,
          filters: {
            itemTypes: effectiveFilters.itemTypes,
            urgencyLevels: effectiveFilters.urgencyLevels
          },
          totalAllocations: result.summary.totalAllocations,
          totalQuantity: result.summary.totalQuantity,
          batchStatus:
            result.summary.totalAllocations > 0
              ? BATCH_STATUS.GENERATED
              : BATCH_STATUS.PROCESSED
        }
      ],
      { session }
    );

    let createdAllocations = [];
    if (result.allocations.length > 0) {
      createdAllocations = await Allocation.insertMany(
        result.allocations.map((item) => ({
          batchId: batch._id,
          requirementId: item.requirementId,
          centreId: item.centreId,
          shelterId: item.shelterId,
          itemType: item.itemType,
          quantity: item.quantity,
          priorityRank: item.priorityRank,
          distanceKm: item.distanceKm,
          reason: item.reason,
          status: ALLOCATION_STATUS.PROPOSED
        })),
        { session }
      );
    }

    await recordAudit(
      {
        eventType: 'ALLOCATION_BATCH_PROPOSED',
        entityType: 'ALLOCATION',
        entityId: batch._id,
        quantity: result.summary.totalQuantity,
        actorId: user._id,
        requestId,
        metadata: {
          strategy: result.strategy,
          totalAllocations: result.summary.totalAllocations,
          filters: effectiveFilters
        }
      },
      session
    );

    return {
      batch,
      allocations: createdAllocations,
      summary: result.summary
    };
  });
}

export async function approveAllocation({
  allocationId,
  user,
  rawIdempotencyKey,
  saveCompletedInsideTx,
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const alloc = await Allocation.findOne({ _id: allocationId }).session(session);
    if (!alloc) {
      throw notFound('Allocation proposal not found.');
    }

    if (user.role === USER_ROLES.COORDINATOR && alloc.centreId !== user.assignedCentreId) {
      throw forbidden('Coordinators can only approve allocations for their assigned centre.');
    }

    if (alloc.status !== ALLOCATION_STATUS.PROPOSED) {
      throw conflict(
        'STALE_ALLOCATION',
        `Allocation is already ${alloc.status} and cannot be approved.`
      );
    }

    const reqDoc = await Requirement.findById(alloc.requirementId).session(session);
    if (!reqDoc) {
      throw notFound('Linked shelter requirement not found.');
    }

    const remainingDemand = Math.max(
      0,
      reqDoc.requestedQuantity - reqDoc.allocatedQuantity - reqDoc.fulfilledQuantity
    );
    if (remainingDemand < alloc.quantity) {
      throw conflict(
        'STALE_ALLOCATION',
        `Requirement remaining demand (${remainingDemand}) is less than proposed allocation (${alloc.quantity}).`
      );
    }

    // 1. Atomic conditional inventory reservation ($gte check inside transaction)
    const { inventory } = await reserveStockAtomic(
      {
        centreId: alloc.centreId,
        itemType: alloc.itemType,
        quantity: alloc.quantity,
        referenceId: alloc._id,
        actorId: user._id,
        note: `Approved allocation for shelter ${alloc.shelterId}`
      },
      session
    );

    // 2. Conditional transition PROPOSED -> RESERVED
    const reservedAlloc = await Allocation.findOneAndUpdate(
      { _id: alloc._id, status: ALLOCATION_STATUS.PROPOSED },
      {
        $set: {
          status: ALLOCATION_STATUS.RESERVED,
          idempotencyKey: rawIdempotencyKey || undefined,
          approvedBy: user._id,
          approvedAt: new Date()
        }
      },
      { new: true, session }
    );
    if (!reservedAlloc) {
      throw conflict('STALE_ALLOCATION', 'Allocation was modified concurrently.');
    }

    // 3. Increment requirement allocatedQuantity and recalculate status
    reqDoc.allocatedQuantity += alloc.quantity;
    reqDoc.status = computeRequirementStatus({
      requestedQuantity: reqDoc.requestedQuantity,
      allocatedQuantity: reqDoc.allocatedQuantity,
      fulfilledQuantity: reqDoc.fulfilledQuantity
    });
    reqDoc.version += 1;
    await reqDoc.save({ session });

    // 4. Create Delivery job in AVAILABLE status
    const [delivery] = await Delivery.create(
      [
        {
          allocationId: reservedAlloc._id,
          centreId: reservedAlloc.centreId,
          shelterId: reservedAlloc.shelterId,
          itemType: reservedAlloc.itemType,
          quantity: reservedAlloc.quantity,
          volunteerId: null,
          status: DELIVERY_STATUS.AVAILABLE
        }
      ],
      { session }
    );

    // 5. Update batch status & record audit
    await syncBatchStatus(reservedAlloc.batchId, session);

    await recordAudit(
      {
        eventType: 'INVENTORY_RESERVED',
        entityType: 'ALLOCATION',
        entityId: reservedAlloc._id,
        quantity: reservedAlloc.quantity,
        actorId: user._id,
        requestId,
        metadata: {
          centreId: reservedAlloc.centreId,
          shelterId: reservedAlloc.shelterId,
          itemType: reservedAlloc.itemType,
          deliveryId: delivery._id
        }
      },
      session
    );

    const responseBody = {
      success: true,
      message: 'Allocation approved and inventory reserved.',
      data: {
        allocation: reservedAlloc,
        delivery,
        inventory,
        requirement: reqDoc
      }
    };

    if (saveCompletedInsideTx) {
      await saveCompletedInsideTx({ statusCode: 200, responseBody }, session);
    }

    return { statusCode: 200, responseBody };
  });
}

export async function rejectAllocation({ allocationId, user, reason = 'Rejected by coordinator', requestId = null }) {
  return runInTransaction(async (session) => {
    const alloc = await Allocation.findById(allocationId).session(session);
    if (!alloc) {
      throw notFound('Allocation not found.');
    }
    if (user.role === USER_ROLES.COORDINATOR && alloc.centreId !== user.assignedCentreId) {
      throw forbidden('Coordinators can only reject allocations for their assigned centre.');
    }
    if (alloc.status !== ALLOCATION_STATUS.PROPOSED) {
      throw conflict('INVALID_ALLOCATION_STATE', `Only PROPOSED allocations can be rejected (current: ${alloc.status}).`);
    }

    alloc.status = ALLOCATION_STATUS.RELEASED;
    alloc.releasedBy = user._id;
    alloc.releasedAt = new Date();
    alloc.releaseReason = reason;
    await alloc.save({ session });

    await syncBatchStatus(alloc.batchId, session);

    await recordAudit(
      {
        eventType: 'ALLOCATION_REJECTED',
        entityType: 'ALLOCATION',
        entityId: alloc._id,
        quantity: alloc.quantity,
        actorId: user._id,
        requestId,
        metadata: { reason }
      },
      session
    );

    return alloc;
  });
}

export async function releaseAllocation({ allocationId, user, reason = 'Manual release before pickup', requestId = null }) {
  return runInTransaction(async (session) => {
    const alloc = await Allocation.findById(allocationId).session(session);
    if (!alloc) {
      throw notFound('Allocation not found.');
    }
    if (user.role === USER_ROLES.COORDINATOR && alloc.centreId !== user.assignedCentreId) {
      throw forbidden('Coordinators can only release allocations for their assigned centre.');
    }

    if (alloc.status === ALLOCATION_STATUS.PROPOSED) {
      alloc.status = ALLOCATION_STATUS.RELEASED;
      alloc.releasedBy = user._id;
      alloc.releasedAt = new Date();
      alloc.releaseReason = reason;
      await alloc.save({ session });
      await syncBatchStatus(alloc.batchId, session);
      return { allocation: alloc, inventory: null, delivery: null };
    }

    if (alloc.status !== ALLOCATION_STATUS.RESERVED) {
      throw conflict('INVALID_ALLOCATION_STATE', `Cannot release allocation in status ${alloc.status}.`);
    }

    const delivery = await Delivery.findOne({ allocationId: alloc._id }).session(session);
    if (
      delivery &&
      ![DELIVERY_STATUS.AVAILABLE, DELIVERY_STATUS.ASSIGNED].includes(delivery.status)
    ) {
      throw conflict(
        'DELIVERY_ALREADY_IN_PROGRESS',
        `Cannot release allocation because linked delivery is already ${delivery.status}.`
      );
    }

    const { inventory } = await releaseReservedStock(
      {
        centreId: alloc.centreId,
        itemType: alloc.itemType,
        quantity: alloc.quantity,
        referenceId: alloc._id,
        actorId: user._id,
        note: reason
      },
      session
    );

    alloc.status = ALLOCATION_STATUS.RELEASED;
    alloc.releasedBy = user._id;
    alloc.releasedAt = new Date();
    alloc.releaseReason = reason;
    await alloc.save({ session });

    if (delivery) {
      delivery.status = DELIVERY_STATUS.CANCELLED;
      delivery.cancelledAt = new Date();
      delivery.cancellationReason = reason;
      await delivery.save({ session });
    }

    const reqDoc = await Requirement.findById(alloc.requirementId).session(session);
    if (reqDoc) {
      reqDoc.allocatedQuantity = Math.max(0, reqDoc.allocatedQuantity - alloc.quantity);
      reqDoc.status = computeRequirementStatus({
        requestedQuantity: reqDoc.requestedQuantity,
        allocatedQuantity: reqDoc.allocatedQuantity,
        fulfilledQuantity: reqDoc.fulfilledQuantity
      });
      reqDoc.version += 1;
      await reqDoc.save({ session });
    }

    await syncBatchStatus(alloc.batchId, session);

    await recordAudit(
      {
        eventType: 'ALLOCATION_RELEASED',
        entityType: 'ALLOCATION',
        entityId: alloc._id,
        quantity: alloc.quantity,
        actorId: user._id,
        requestId,
        metadata: { reason, centreId: alloc.centreId, shelterId: alloc.shelterId }
      },
      session
    );

    return { allocation: alloc, inventory, delivery };
  });
}
