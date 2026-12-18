import { INVENTORY_LEDGER_EVENTS } from '../constants/index.js';
import { Inventory, InventoryLedger } from '../models/index.js';
import { AppError, conflict } from '../utils/errors.js';

export function assertInventoryInvariant(inv) {
  if (!inv) {
    throw new AppError(500, 'INVENTORY_MISSING', 'Inventory record missing during invariant check.');
  }
  const sum =
    inv.availableQuantity +
    inv.reservedQuantity +
    inv.inTransitQuantity +
    inv.deliveredQuantity;

  if (
    inv.totalQuantity < 0 ||
    inv.availableQuantity < 0 ||
    inv.reservedQuantity < 0 ||
    inv.inTransitQuantity < 0 ||
    inv.deliveredQuantity < 0 ||
    inv.totalQuantity !== sum
  ) {
    throw new AppError(
      500,
      'INVENTORY_INVARIANT_VIOLATION',
      `Inventory invariant violated for ${inv.centreId}:${inv.itemType} (total=${inv.totalQuantity}, sum=${sum}).`
    );
  }
}

async function appendLedger(
  {
    centreId,
    itemType,
    eventType,
    deltaTotal = 0,
    deltaAvailable = 0,
    deltaReserved = 0,
    deltaInTransit = 0,
    deltaDelivered = 0,
    referenceType,
    referenceId,
    actorId,
    note = ''
  },
  session
) {
  const [entry] = await InventoryLedger.create(
    [
      {
        centreId,
        itemType,
        eventType,
        deltaTotal,
        deltaAvailable,
        deltaReserved,
        deltaInTransit,
        deltaDelivered,
        referenceType,
        referenceId: String(referenceId),
        actorId,
        note,
        createdAt: new Date()
      }
    ],
    session ? { session } : undefined
  );
  return entry;
}

export async function addDonationStock(
  { centreId, itemType, quantity, referenceId, actorId, note = '' },
  session
) {
  const updated = await Inventory.findOneAndUpdate(
    { centreId, itemType },
    {
      $inc: {
        totalQuantity: quantity,
        availableQuantity: quantity,
        version: 1
      }
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session
    }
  );
  assertInventoryInvariant(updated);

  const ledger = await appendLedger(
    {
      centreId,
      itemType,
      eventType: INVENTORY_LEDGER_EVENTS.DONATION_RECEIVED,
      deltaTotal: quantity,
      deltaAvailable: quantity,
      referenceType: 'DONATION',
      referenceId,
      actorId,
      note
    },
    session
  );

  return { inventory: updated, ledger };
}

export async function reserveStockAtomic(
  { centreId, itemType, quantity, referenceId, actorId, note = '' },
  session
) {
  const updated = await Inventory.findOneAndUpdate(
    {
      centreId,
      itemType,
      availableQuantity: { $gte: quantity }
    },
    {
      $inc: {
        availableQuantity: -quantity,
        reservedQuantity: quantity,
        version: 1
      }
    },
    { new: true, session }
  );

  if (!updated) {
    throw conflict(
      'INSUFFICIENT_INVENTORY',
      `Insufficient available ${itemType} stock at centre ${centreId} for quantity ${quantity}.`
    );
  }
  assertInventoryInvariant(updated);

  const ledger = await appendLedger(
    {
      centreId,
      itemType,
      eventType: INVENTORY_LEDGER_EVENTS.INVENTORY_RESERVED,
      deltaAvailable: -quantity,
      deltaReserved: quantity,
      referenceType: 'ALLOCATION',
      referenceId,
      actorId,
      note
    },
    session
  );

  return { inventory: updated, ledger };
}

export async function releaseReservedStock(
  { centreId, itemType, quantity, referenceId, actorId, note = '' },
  session
) {
  const updated = await Inventory.findOneAndUpdate(
    {
      centreId,
      itemType,
      reservedQuantity: { $gte: quantity }
    },
    {
      $inc: {
        availableQuantity: quantity,
        reservedQuantity: -quantity,
        version: 1
      }
    },
    { new: true, session }
  );

  if (!updated) {
    throw conflict(
      'INSUFFICIENT_RESERVED_INVENTORY',
      `Cannot release ${quantity} ${itemType} from centre ${centreId}; reserved quantity is insufficient.`
    );
  }
  assertInventoryInvariant(updated);

  const ledger = await appendLedger(
    {
      centreId,
      itemType,
      eventType: INVENTORY_LEDGER_EVENTS.RESERVATION_RELEASED,
      deltaAvailable: quantity,
      deltaReserved: -quantity,
      referenceType: 'ALLOCATION',
      referenceId,
      actorId,
      note
    },
    session
  );

  return { inventory: updated, ledger };
}

export async function dispatchReservedStock(
  { centreId, itemType, quantity, referenceId, actorId, note = '' },
  session
) {
  const updated = await Inventory.findOneAndUpdate(
    {
      centreId,
      itemType,
      reservedQuantity: { $gte: quantity }
    },
    {
      $inc: {
        reservedQuantity: -quantity,
        inTransitQuantity: quantity,
        version: 1
      }
    },
    { new: true, session }
  );

  if (!updated) {
    throw conflict(
      'INSUFFICIENT_RESERVED_INVENTORY',
      `Cannot dispatch ${quantity} ${itemType} from centre ${centreId}.`
    );
  }
  assertInventoryInvariant(updated);

  const ledger = await appendLedger(
    {
      centreId,
      itemType,
      eventType: INVENTORY_LEDGER_EVENTS.PICKUP_DISPATCHED,
      deltaReserved: -quantity,
      deltaInTransit: quantity,
      referenceType: 'DELIVERY',
      referenceId,
      actorId,
      note
    },
    session
  );

  return { inventory: updated, ledger };
}

export async function completeDeliveryStock(
  { centreId, itemType, quantity, referenceId, actorId, note = '' },
  session
) {
  const updated = await Inventory.findOneAndUpdate(
    {
      centreId,
      itemType,
      inTransitQuantity: { $gte: quantity }
    },
    {
      $inc: {
        inTransitQuantity: -quantity,
        deliveredQuantity: quantity,
        version: 1
      }
    },
    { new: true, session }
  );

  if (!updated) {
    throw conflict(
      'INSUFFICIENT_IN_TRANSIT_INVENTORY',
      `Cannot complete delivery of ${quantity} ${itemType} from centre ${centreId}.`
    );
  }
  assertInventoryInvariant(updated);

  const ledger = await appendLedger(
    {
      centreId,
      itemType,
      eventType: INVENTORY_LEDGER_EVENTS.DELIVERY_COMPLETED,
      deltaInTransit: -quantity,
      deltaDelivered: quantity,
      referenceType: 'DELIVERY',
      referenceId,
      actorId,
      note
    },
    session
  );

  return { inventory: updated, ledger };
}

export async function adjustAvailableStock(
  { centreId, itemType, deltaQuantity, referenceId, actorId, note },
  session
) {
  if (deltaQuantity === 0) {
    throw conflict('INVALID_ADJUSTMENT', 'Adjustment quantity cannot be zero.');
  }

  let updated;
  let eventType;
  if (deltaQuantity > 0) {
    eventType = INVENTORY_LEDGER_EVENTS.STOCK_ADDED;
    updated = await Inventory.findOneAndUpdate(
      { centreId, itemType },
      {
        $inc: {
          totalQuantity: deltaQuantity,
          availableQuantity: deltaQuantity,
          version: 1
        }
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, session }
    );
  } else {
    const absQty = Math.abs(deltaQuantity);
    eventType = INVENTORY_LEDGER_EVENTS.STOCK_WRITE_OFF;
    updated = await Inventory.findOneAndUpdate(
      { centreId, itemType, availableQuantity: { $gte: absQty } },
      {
        $inc: {
          totalQuantity: -absQty,
          availableQuantity: -absQty,
          version: 1
        }
      },
      { new: true, session }
    );
    if (!updated) {
      throw conflict(
        'INSUFFICIENT_INVENTORY',
        `Cannot write off ${absQty} ${itemType} at ${centreId}; only available stock can be reduced.`
      );
    }
  }

  assertInventoryInvariant(updated);

  const ledger = await appendLedger(
    {
      centreId,
      itemType,
      eventType,
      deltaTotal: deltaQuantity,
      deltaAvailable: deltaQuantity,
      referenceType: 'ADJUSTMENT',
      referenceId,
      actorId,
      note
    },
    session
  );

  return { inventory: updated, ledger };
}
