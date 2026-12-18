import {
  ALLOCATION_STATUS,
  DELIVERY_STATUS,
  RECONCILIATION_STATUS,
  REQUIREMENT_STATUS,
  USER_ROLES
} from '../constants/index.js';
import { Allocation, Delivery, Requirement } from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { recordAudit } from './auditService.js';
import { releaseReservedStock } from './inventoryService.js';
import { runInTransaction } from './transactionService.js';

export function computeRequirementStatus({
  requestedQuantity,
  allocatedQuantity,
  fulfilledQuantity,
  preserveReduced = false
}) {
  if (fulfilledQuantity >= requestedQuantity) {
    return REQUIREMENT_STATUS.MET;
  }
  if (preserveReduced) {
    return REQUIREMENT_STATUS.REDUCED;
  }
  if (allocatedQuantity > 0 || fulfilledQuantity > 0) {
    return REQUIREMENT_STATUS.PARTIAL;
  }
  return REQUIREMENT_STATUS.OPEN;
}

export async function reconcileRequirementInTx(
  { requirementId, actorId, requestId = null, reason = 'Requirement reduced' },
  session
) {
  const reqDoc = await Requirement.findById(requirementId).session(session);
  if (!reqDoc) {
    throw notFound('Requirement not found.');
  }

  let releasedProposedQuantity = 0;
  let releasedReservedQuantity = 0;
  let protectedInTransitQuantity = 0;

  // 1. Release all PROPOSED allocations if there is excess or even if demand dropped below requested
  // First compute total active commitment (allocated + fulfilled)
  let currentCommitted = reqDoc.allocatedQuantity + reqDoc.fulfilledQuantity;
  let excessToRelease = Math.max(0, currentCommitted - reqDoc.requestedQuantity);

  // First release any PROPOSED allocations if excess exists (they haven't reserved stock)
  const proposedAllocs = await Allocation.find({
    requirementId: reqDoc._id,
    status: ALLOCATION_STATUS.PROPOSED
  })
    .sort({ createdAt: -1 })
    .session(session);

  if (excessToRelease > 0) {
    for (const alloc of proposedAllocs) {
      alloc.status = ALLOCATION_STATUS.RELEASED;
      alloc.releasedBy = actorId;
      alloc.releasedAt = new Date();
      alloc.releaseReason = reason;
      await alloc.save({ session });
      releasedProposedQuantity += alloc.quantity;
    }
  }

  // 2. Reconcile RESERVED allocations against excessToRelease
  const reservedAllocs = await Allocation.find({
    requirementId: reqDoc._id,
    status: ALLOCATION_STATUS.RESERVED
  })
    .sort({ createdAt: -1 })
    .session(session);

  const allocationIds = reservedAllocs.map((a) => a._id);
  const linkedDeliveries = await Delivery.find({ allocationId: { $in: allocationIds } }).session(session);
  const deliveryByAllocId = new Map(linkedDeliveries.map((d) => [String(d.allocationId), d]));

  // Order reserved allocations: AVAILABLE deliveries first, then ASSIGNED deliveries
  const statusOrder = {
    [DELIVERY_STATUS.AVAILABLE]: 1,
    [DELIVERY_STATUS.ASSIGNED]: 2,
    [DELIVERY_STATUS.PICKED_UP]: 3,
    [DELIVERY_STATUS.IN_TRANSIT]: 4,
    [DELIVERY_STATUS.DELIVERED]: 5
  };

  const sortedReserved = reservedAllocs.slice().sort((a, b) => {
    const da = deliveryByAllocId.get(String(a._id));
    const db = deliveryByAllocId.get(String(b._id));
    const oa = statusOrder[da?.status] || 99;
    const ob = statusOrder[db?.status] || 99;
    if (oa !== ob) return oa - ob;

    // Prefer whole-allocation releases that fit within excessToRelease before splitting larger ones
    const aFits = a.quantity <= excessToRelease ? 0 : 1;
    const bFits = b.quantity <= excessToRelease ? 0 : 1;
    if (aFits !== bFits) return aFits - bFits;

    return b.quantity - a.quantity;
  });

  for (const alloc of sortedReserved) {
    const delivery = deliveryByAllocId.get(String(alloc._id));
    const delStatus = delivery?.status || DELIVERY_STATUS.AVAILABLE;

    const isProtected =
      delStatus === DELIVERY_STATUS.PICKED_UP ||
      delStatus === DELIVERY_STATUS.IN_TRANSIT ||
      delStatus === DELIVERY_STATUS.DELIVERED;

    if (isProtected) {
      if (delStatus === DELIVERY_STATUS.PICKED_UP || delStatus === DELIVERY_STATUS.IN_TRANSIT) {
        protectedInTransitQuantity += alloc.quantity;
      }
      continue;
    }

    if (excessToRelease <= 0) continue;

    if (alloc.quantity <= excessToRelease) {
      // Release the entire allocation and cancel its pre-pickup delivery
      await releaseReservedStock(
        {
          centreId: alloc.centreId,
          itemType: alloc.itemType,
          quantity: alloc.quantity,
          referenceId: alloc._id,
          actorId,
          note: reason
        },
        session
      );

      alloc.status = ALLOCATION_STATUS.RELEASED;
      alloc.releasedBy = actorId;
      alloc.releasedAt = new Date();
      alloc.releaseReason = reason;
      await alloc.save({ session });

      if (delivery) {
        delivery.status = DELIVERY_STATUS.CANCELLED;
        delivery.cancelledAt = new Date();
        delivery.cancellationReason = reason;
        await delivery.save({ session });
      }

      reqDoc.allocatedQuantity = Math.max(0, reqDoc.allocatedQuantity - alloc.quantity);
      releasedReservedQuantity += alloc.quantity;
      excessToRelease -= alloc.quantity;
    } else {
      // Partial release from an unpicked pre-pickup allocation (e.g., 80 reserved, excess = 20 -> shrink to 60 & release 20)
      const releaseQty = excessToRelease;
      await releaseReservedStock(
        {
          centreId: alloc.centreId,
          itemType: alloc.itemType,
          quantity: releaseQty,
          referenceId: alloc._id,
          actorId,
          note: `${reason} (partial surplus release: ${releaseQty})`
        },
        session
      );

      alloc.quantity -= releaseQty;
      await alloc.save({ session });

      if (delivery) {
        delivery.quantity -= releaseQty;
        await delivery.save({ session });
      }

      // Create an explicit RELEASED audit allocation record for the released portion
      await Allocation.create(
        [
          {
            batchId: alloc.batchId,
            requirementId: alloc.requirementId,
            centreId: alloc.centreId,
            shelterId: alloc.shelterId,
            itemType: alloc.itemType,
            quantity: releaseQty,
            priorityRank: alloc.priorityRank,
            distanceKm: alloc.distanceKm,
            reason: `Partial reconciliation release from allocation ${alloc._id}`,
            status: ALLOCATION_STATUS.RELEASED,
            releasedBy: actorId,
            releasedAt: new Date(),
            releaseReason: reason
          }
        ],
        { session }
      );

      reqDoc.allocatedQuantity = Math.max(0, reqDoc.allocatedQuantity - releaseQty);
      releasedReservedQuantity += releaseQty;
      excessToRelease = 0;
    }
  }

  const alreadyFulfilledExcess = Math.max(0, reqDoc.fulfilledQuantity - reqDoc.requestedQuantity);
  const remainingUnreconciledExcess = Math.max(
    0,
    reqDoc.allocatedQuantity + reqDoc.fulfilledQuantity - reqDoc.requestedQuantity
  );

  let reconciliationStatus = RECONCILIATION_STATUS.COMPLETED;
  if (remainingUnreconciledExcess > 0) {
    reconciliationStatus = RECONCILIATION_STATUS.BLOCKED;
  }

  reqDoc.reconciliationStatus = reconciliationStatus;
  reqDoc.status = computeRequirementStatus({
    requestedQuantity: reqDoc.requestedQuantity,
    allocatedQuantity: reqDoc.allocatedQuantity,
    fulfilledQuantity: reqDoc.fulfilledQuantity,
    preserveReduced: true
  });
  reqDoc.version += 1;
  await reqDoc.save({ session });

  await recordAudit(
    {
      eventType: 'REQUIREMENT_RECONCILED',
      entityType: 'REQUIREMENT',
      entityId: reqDoc._id,
      quantity: releasedReservedQuantity + releasedProposedQuantity,
      actorId,
      requestId,
      metadata: {
        requestedQuantity: reqDoc.requestedQuantity,
        allocatedQuantity: reqDoc.allocatedQuantity,
        fulfilledQuantity: reqDoc.fulfilledQuantity,
        releasedProposedQuantity,
        releasedReservedQuantity,
        protectedInTransitQuantity,
        alreadyFulfilledExcess,
        reconciliationStatus
      }
    },
    session
  );

  return {
    requirement: reqDoc,
    releasedProposedQuantity,
    releasedReservedQuantity,
    protectedInTransitQuantity,
    alreadyFulfilledExcess,
    reconciliationStatus
  };
}

export async function updateRequirementAndReconcile({
  requirementId,
  updates,
  user,
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const reqDoc = await Requirement.findById(requirementId).session(session);
    if (!reqDoc) {
      throw notFound('Requirement not found.');
    }

    if (user.role === USER_ROLES.SHELTER && reqDoc.shelterId !== user.assignedShelterId) {
      throw forbidden('You can only update requirements belonging to your assigned shelter.');
    }

    const prevRequested = reqDoc.requestedQuantity;
    if (updates.requestedQuantity !== undefined) {
      reqDoc.requestedQuantity = updates.requestedQuantity;
    }
    if (updates.urgency !== undefined) {
      reqDoc.urgency = updates.urgency;
    }
    if (updates.neededByDate !== undefined) {
      reqDoc.neededByDate = updates.neededByDate;
    }
    if (updates.notes !== undefined) {
      reqDoc.notes = updates.notes;
    }

    const isReduction =
      updates.requestedQuantity !== undefined && updates.requestedQuantity < prevRequested;

    if (isReduction) {
      reqDoc.status = REQUIREMENT_STATUS.REDUCED;
      reqDoc.reconciliationStatus = RECONCILIATION_STATUS.PENDING;
      reqDoc.version += 1;
      await reqDoc.save({ session });

      await recordAudit(
        {
          eventType: 'REQUIREMENT_REDUCED',
          entityType: 'REQUIREMENT',
          entityId: reqDoc._id,
          quantity: prevRequested - updates.requestedQuantity,
          actorId: user._id,
          requestId,
          metadata: {
            previousRequestedQuantity: prevRequested,
            newRequestedQuantity: updates.requestedQuantity
          }
        },
        session
      );

      return reconcileRequirementInTx(
        {
          requirementId: reqDoc._id,
          actorId: user._id,
          requestId,
          reason: `Requirement reduced from ${prevRequested} to ${updates.requestedQuantity}`
        },
        session
      );
    }

    reqDoc.status = computeRequirementStatus({
      requestedQuantity: reqDoc.requestedQuantity,
      allocatedQuantity: reqDoc.allocatedQuantity,
      fulfilledQuantity: reqDoc.fulfilledQuantity,
      preserveReduced: false
    });
    reqDoc.version += 1;
    await reqDoc.save({ session });

    await recordAudit(
      {
        eventType: 'REQUIREMENT_UPDATED',
        entityType: 'REQUIREMENT',
        entityId: reqDoc._id,
        quantity: reqDoc.requestedQuantity,
        actorId: user._id,
        requestId,
        metadata: { updates }
      },
      session
    );

    return {
      requirement: reqDoc,
      releasedProposedQuantity: 0,
      releasedReservedQuantity: 0,
      protectedInTransitQuantity: 0,
      alreadyFulfilledExcess: 0,
      reconciliationStatus: reqDoc.reconciliationStatus
    };
  });
}

export async function cancelRequirementSafely({ requirementId, user, reason = 'Cancelled by admin', requestId = null }) {
  return runInTransaction(async (session) => {
    const reqDoc = await Requirement.findById(requirementId).session(session);
    if (!reqDoc) {
      throw notFound('Requirement not found.');
    }

    if (reqDoc.fulfilledQuantity > 0) {
      throw conflict(
        'CANNOT_CANCEL_FULFILLED_REQUIREMENT',
        'Cannot cancel a requirement that already has fulfilled deliveries.'
      );
    }

    const activeDeliveries = await Delivery.find({
      allocationId: {
        $in: (await Allocation.find({ requirementId: reqDoc._id, status: ALLOCATION_STATUS.RESERVED }).session(session)).map(
          (a) => a._id
        )
      },
      status: { $in: [DELIVERY_STATUS.PICKED_UP, DELIVERY_STATUS.IN_TRANSIT, DELIVERY_STATUS.DELIVERED] }
    }).session(session);

    if (activeDeliveries.length > 0) {
      throw conflict(
        'PROTECTED_DELIVERIES_IN_PROGRESS',
        'Cannot cancel requirement while supplies are picked up or in transit.'
      );
    }

    // Release all PROPOSED and RESERVED pre-pickup allocations
    const reservedAllocs = await Allocation.find({
      requirementId: reqDoc._id,
      status: { $in: [ALLOCATION_STATUS.PROPOSED, ALLOCATION_STATUS.RESERVED] }
    }).session(session);

    for (const alloc of reservedAllocs) {
      if (alloc.status === ALLOCATION_STATUS.RESERVED) {
        await releaseReservedStock(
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
        await Delivery.findOneAndUpdate(
          { allocationId: alloc._id },
          {
            $set: {
              status: DELIVERY_STATUS.CANCELLED,
              cancelledAt: new Date(),
              cancellationReason: reason
            }
          },
          { session }
        );
      }
      alloc.status = ALLOCATION_STATUS.RELEASED;
      alloc.releasedBy = user._id;
      alloc.releasedAt = new Date();
      alloc.releaseReason = reason;
      await alloc.save({ session });
    }

    reqDoc.allocatedQuantity = 0;
    reqDoc.status = REQUIREMENT_STATUS.REDUCED;
    reqDoc.reconciliationStatus = RECONCILIATION_STATUS.COMPLETED;
    reqDoc.notes = `${reqDoc.notes ? `${reqDoc.notes} | ` : ''}Cancelled: ${reason}`;
    reqDoc.version += 1;
    await reqDoc.save({ session });

    await recordAudit(
      {
        eventType: 'REQUIREMENT_CANCELLED',
        entityType: 'REQUIREMENT',
        entityId: reqDoc._id,
        quantity: 0,
        actorId: user._id,
        requestId,
        metadata: { reason }
      },
      session
    );

    return reqDoc;
  });
}

export async function runManualReconciliation({ requirementId, user, requestId = null }) {
  return runInTransaction(async (session) => {
    const reqDoc = await Requirement.findById(requirementId).session(session);
    if (!reqDoc) {
      throw notFound('Requirement not found.');
    }
    if (user.role === USER_ROLES.COORDINATOR && !user.assignedCentreId) {
      throw forbidden('Coordinator has no assigned centre.');
    }
    return reconcileRequirementInTx(
      {
        requirementId,
        actorId: user._id,
        requestId,
        reason: 'Manual reconciliation triggered'
      },
      session
    );
  });
}
