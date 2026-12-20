import {
  ALLOCATION_STATUS,
  DELIVERY_PATCH_ALLOWED_TRANSITIONS,
  DELIVERY_STATUS,
  USER_ROLES
} from '../constants/index.js';
import { Allocation, Delivery, Requirement } from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { recordAudit } from './auditService.js';
import {
  completeDeliveryStock,
  dispatchReservedStock,
  releaseReservedStock
} from './inventoryService.js';
import { computeRequirementStatus } from './requirementService.js';
import { runInTransaction } from './transactionService.js';

export async function claimDelivery({
  deliveryId,
  user,
  rawIdempotencyKey,
  saveCompletedInsideTx,
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const existing = await Delivery.findById(deliveryId).session(session);
    if (!existing) {
      throw notFound('Delivery not found.');
    }

    const claimed = await Delivery.findOneAndUpdate(
      {
        _id: deliveryId,
        status: DELIVERY_STATUS.AVAILABLE
      },
      {
        $set: {
          status: DELIVERY_STATUS.ASSIGNED,
          volunteerId: user._id,
          assignedAt: new Date(),
          idempotencyKey: rawIdempotencyKey || undefined
        }
      },
      { new: true, session }
    );

    if (!claimed) {
      throw conflict(
        'DELIVERY_ALREADY_CLAIMED',
        `Delivery is no longer available (current status: ${existing.status}).`
      );
    }

    await recordAudit(
      {
        eventType: 'DELIVERY_CLAIMED',
        entityType: 'DELIVERY',
        entityId: claimed._id,
        quantity: claimed.quantity,
        actorId: user._id,
        requestId,
        metadata: {
          centreId: claimed.centreId,
          shelterId: claimed.shelterId
        }
      },
      session
    );

    const responseBody = {
      success: true,
      message: 'Delivery claimed successfully.',
      data: { delivery: claimed }
    };

    if (saveCompletedInsideTx) {
      await saveCompletedInsideTx({ statusCode: 200, responseBody }, session);
    }

    return { statusCode: 200, responseBody };
  });
}

export async function transitionDeliveryStatus({
  deliveryId,
  nextStatus,
  user,
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const delivery = await Delivery.findById(deliveryId).session(session);
    if (!delivery) {
      throw notFound('Delivery not found.');
    }

    if (
      user.role === USER_ROLES.VOLUNTEER &&
      String(delivery.volunteerId) !== String(user._id)
    ) {
      throw forbidden('You can only update deliveries assigned to you.');
    }

    const allowedNext = DELIVERY_PATCH_ALLOWED_TRANSITIONS[delivery.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      throw badRequest(
        'INVALID_DELIVERY_TRANSITION',
        `Cannot transition delivery from ${delivery.status} to ${nextStatus}.`
      );
    }

    const timestampPatch =
      nextStatus === DELIVERY_STATUS.PICKED_UP
        ? { pickedUpAt: new Date() }
        : { inTransitAt: new Date() };

    const updatedDelivery = await Delivery.findOneAndUpdate(
      { _id: delivery._id, status: delivery.status },
      {
        $set: {
          status: nextStatus,
          ...timestampPatch
        }
      },
      { new: true, session }
    );

    if (!updatedDelivery) {
      throw conflict('CONCURRENT_DELIVERY_UPDATE', 'Delivery status was modified concurrently.');
    }

    let updatedInventory = null;
    if (nextStatus === DELIVERY_STATUS.PICKED_UP) {
      const { inventory } = await dispatchReservedStock(
        {
          centreId: updatedDelivery.centreId,
          itemType: updatedDelivery.itemType,
          quantity: updatedDelivery.quantity,
          referenceId: updatedDelivery._id,
          actorId: user._id,
          note: `Picked up by volunteer for shelter ${updatedDelivery.shelterId}`
        },
        session
      );
      updatedInventory = inventory;
    }

    await recordAudit(
      {
        eventType: 'DELIVERY_STATUS_UPDATED',
        entityType: 'DELIVERY',
        entityId: updatedDelivery._id,
        quantity: updatedDelivery.quantity,
        actorId: user._id,
        requestId,
        metadata: {
          fromStatus: delivery.status,
          toStatus: nextStatus
        }
      },
      session
    );

    return {
      delivery: updatedDelivery,
      inventory: updatedInventory
    };
  });
}

export async function attachDeliveryProof({
  deliveryId,
  proofObjectKey,
  user,
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const delivery = await Delivery.findById(deliveryId).session(session);
    if (!delivery) {
      throw notFound('Delivery not found.');
    }

    if (
      user.role === USER_ROLES.VOLUNTEER &&
      String(delivery.volunteerId) !== String(user._id)
    ) {
      throw forbidden('You can only attach proof for your own assigned deliveries.');
    }

    if (delivery.status !== DELIVERY_STATUS.IN_TRANSIT) {
      throw conflict(
        'DELIVERY_NOT_IN_TRANSIT',
        `Proof can only be attached while delivery is IN_TRANSIT (current status: ${delivery.status}).`
      );
    }

    const expectedPrefix = `delivery-proofs/${delivery._id}/`;
    if (
      typeof proofObjectKey !== 'string' ||
      !proofObjectKey.trim().startsWith(expectedPrefix)
    ) {
      throw badRequest(
        'INVALID_PROOF_KEY',
        'Proof object key does not match this delivery.'
      );
    }

    const cleanKey = proofObjectKey.trim();
    const updatedDelivery = await Delivery.findOneAndUpdate(
      { _id: delivery._id, status: DELIVERY_STATUS.IN_TRANSIT },
      { $set: { proofObjectKey: cleanKey } },
      { new: true, session }
    );

    if (!updatedDelivery) {
      throw conflict('CONCURRENT_DELIVERY_UPDATE', 'Delivery status was modified concurrently.');
    }

    await recordAudit(
      {
        eventType: 'DELIVERY_PROOF_ATTACHED',
        entityType: 'DELIVERY',
        entityId: updatedDelivery._id,
        quantity: updatedDelivery.quantity,
        actorId: user._id,
        requestId,
        metadata: {
          proofObjectKey: cleanKey
        }
      },
      session
    );

    return { delivery: updatedDelivery };
  });
}

export async function confirmDeliveryReceipt({
  deliveryId,
  user,
  proofObjectKey = null,
  saveCompletedInsideTx,
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const delivery = await Delivery.findById(deliveryId).session(session);
    if (!delivery) {
      throw notFound('Delivery not found.');
    }

    if (user.role === USER_ROLES.SHELTER && delivery.shelterId !== user.assignedShelterId) {
      throw forbidden('Shelters can only confirm deliveries addressed to their own shelter.');
    }

    if (delivery.status !== DELIVERY_STATUS.IN_TRANSIT) {
      throw conflict(
        'DELIVERY_NOT_IN_TRANSIT',
        `Delivery must be IN_TRANSIT before confirmation (current status: ${delivery.status}).`
      );
    }

    const updatedDelivery = await Delivery.findOneAndUpdate(
      { _id: delivery._id, status: DELIVERY_STATUS.IN_TRANSIT },
      {
        $set: {
          status: DELIVERY_STATUS.DELIVERED,
          deliveredAt: new Date(),
          ...(proofObjectKey ? { proofObjectKey } : {})
        }
      },
      { new: true, session }
    );

    if (!updatedDelivery) {
      throw conflict('CONCURRENT_DELIVERY_UPDATE', 'Delivery was already confirmed or updated.');
    }

    // Move inventory from inTransit -> delivered
    const { inventory } = await completeDeliveryStock(
      {
        centreId: updatedDelivery.centreId,
        itemType: updatedDelivery.itemType,
        quantity: updatedDelivery.quantity,
        referenceId: updatedDelivery._id,
        actorId: user._id,
        note: `Confirmed delivered to shelter ${updatedDelivery.shelterId}`
      },
      session
    );

    // Mark allocation FULFILLED
    const alloc = await Allocation.findOneAndUpdate(
      { _id: updatedDelivery.allocationId, status: ALLOCATION_STATUS.RESERVED },
      { $set: { status: ALLOCATION_STATUS.FULFILLED } },
      { new: true, session }
    );

    // Update requirement counters (decrease allocatedQuantity, increase fulfilledQuantity)
    let reqDoc = null;
    if (alloc) {
      reqDoc = await Requirement.findById(alloc.requirementId).session(session);
      if (reqDoc) {
        reqDoc.allocatedQuantity = Math.max(0, reqDoc.allocatedQuantity - updatedDelivery.quantity);
        reqDoc.fulfilledQuantity += updatedDelivery.quantity;
        reqDoc.status = computeRequirementStatus({
          requestedQuantity: reqDoc.requestedQuantity,
          allocatedQuantity: reqDoc.allocatedQuantity,
          fulfilledQuantity: reqDoc.fulfilledQuantity
        });
        reqDoc.version += 1;
        await reqDoc.save({ session });
      }
    }

    await recordAudit(
      {
        eventType: 'DELIVERY_CONFIRMED',
        entityType: 'DELIVERY',
        entityId: updatedDelivery._id,
        quantity: updatedDelivery.quantity,
        actorId: user._id,
        requestId,
        metadata: {
          shelterId: updatedDelivery.shelterId,
          centreId: updatedDelivery.centreId,
          allocationId: updatedDelivery.allocationId
        }
      },
      session
    );

    const responseBody = {
      success: true,
      message: 'Delivery confirmed and requirement updated.',
      data: {
        delivery: updatedDelivery,
        allocation: alloc,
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

export async function cancelPrePickupDelivery({
  deliveryId,
  user,
  reason = 'Cancelled prior to pickup',
  requestId = null
}) {
  return runInTransaction(async (session) => {
    const delivery = await Delivery.findById(deliveryId).session(session);
    if (!delivery) {
      throw notFound('Delivery not found.');
    }

    if (user.role === USER_ROLES.COORDINATOR && delivery.centreId !== user.assignedCentreId) {
      throw forbidden('Coordinators can only cancel deliveries from their assigned centre.');
    }

    if (
      user.role === USER_ROLES.VOLUNTEER &&
      String(delivery.volunteerId) !== String(user._id)
    ) {
      throw forbidden('Volunteers can only cancel deliveries assigned to themselves.');
    }

    if (![DELIVERY_STATUS.AVAILABLE, DELIVERY_STATUS.ASSIGNED].includes(delivery.status)) {
      throw conflict(
        'CANNOT_CANCEL_AFTER_PICKUP',
        `Cannot cancel delivery once it is ${delivery.status}.`
      );
    }

    const updatedDelivery = await Delivery.findOneAndUpdate(
      {
        _id: delivery._id,
        status: { $in: [DELIVERY_STATUS.AVAILABLE, DELIVERY_STATUS.ASSIGNED] }
      },
      {
        $set: {
          status: DELIVERY_STATUS.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: reason
        }
      },
      { new: true, session }
    );

    if (!updatedDelivery) {
      throw conflict('CONCURRENT_DELIVERY_UPDATE', 'Delivery status changed concurrently.');
    }

    const { inventory } = await releaseReservedStock(
      {
        centreId: updatedDelivery.centreId,
        itemType: updatedDelivery.itemType,
        quantity: updatedDelivery.quantity,
        referenceId: updatedDelivery.allocationId,
        actorId: user._id,
        note: reason
      },
      session
    );

    const alloc = await Allocation.findOneAndUpdate(
      { _id: updatedDelivery.allocationId, status: ALLOCATION_STATUS.RESERVED },
      {
        $set: {
          status: ALLOCATION_STATUS.RELEASED,
          releasedBy: user._id,
          releasedAt: new Date(),
          releaseReason: reason
        }
      },
      { new: true, session }
    );

    if (alloc) {
      const reqDoc = await Requirement.findById(alloc.requirementId).session(session);
      if (reqDoc) {
        reqDoc.allocatedQuantity = Math.max(0, reqDoc.allocatedQuantity - updatedDelivery.quantity);
        reqDoc.status = computeRequirementStatus({
          requestedQuantity: reqDoc.requestedQuantity,
          allocatedQuantity: reqDoc.allocatedQuantity,
          fulfilledQuantity: reqDoc.fulfilledQuantity
        });
        reqDoc.version += 1;
        await reqDoc.save({ session });
      }
    }

    await recordAudit(
      {
        eventType: 'DELIVERY_CANCELLED',
        entityType: 'DELIVERY',
        entityId: updatedDelivery._id,
        quantity: updatedDelivery.quantity,
        actorId: user._id,
        requestId,
        metadata: { reason }
      },
      session
    );

    return {
      delivery: updatedDelivery,
      allocation: alloc,
      inventory
    };
  });
}
