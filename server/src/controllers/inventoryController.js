import crypto from 'node:crypto';
import { USER_ROLES } from '../constants/index.js';
import { CollectionCentre, Inventory, InventoryLedger } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { runIdempotent } from '../services/idempotencyService.js';
import { adjustAvailableStock } from '../services/inventoryService.js';
import { runInTransaction } from '../services/transactionService.js';
import { notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import { validateAdjustmentBody } from '../validators/index.js';

export async function listInventories(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    } else if (req.query.centreId) {
      filter.centreId = String(req.query.centreId).toUpperCase();
    }

    if (req.query.itemType) {
      filter.itemType = String(req.query.itemType).toUpperCase();
    }

    const [inventories, total] = await Promise.all([
      Inventory.find(filter).sort({ centreId: 1, itemType: 1 }).skip(skip).limit(limit).lean(),
      Inventory.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { inventories },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getInventorySummary(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    }

    const inventories = await Inventory.find(filter).lean();

    const totals = inventories.reduce(
      (acc, item) => {
        acc.totalQuantity += item.totalQuantity;
        acc.availableQuantity += item.availableQuantity;
        acc.reservedQuantity += item.reservedQuantity;
        acc.inTransitQuantity += item.inTransitQuantity;
        acc.deliveredQuantity += item.deliveredQuantity;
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

    const byCentre = {};
    for (const item of inventories) {
      if (!byCentre[item.centreId]) {
        byCentre[item.centreId] = {
          centreId: item.centreId,
          totalQuantity: 0,
          availableQuantity: 0,
          reservedQuantity: 0,
          inTransitQuantity: 0,
          deliveredQuantity: 0,
          items: []
        };
      }
      byCentre[item.centreId].totalQuantity += item.totalQuantity;
      byCentre[item.centreId].availableQuantity += item.availableQuantity;
      byCentre[item.centreId].reservedQuantity += item.reservedQuantity;
      byCentre[item.centreId].inTransitQuantity += item.inTransitQuantity;
      byCentre[item.centreId].deliveredQuantity += item.deliveredQuantity;
      byCentre[item.centreId].items.push(item);
    }

    return sendSuccess(res, {
      data: {
        totals,
        byCentre: Object.values(byCentre)
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function createInventoryAdjustment(req, res, next) {
  try {
    const payload = validateAdjustmentBody(req.body);
    const centre = await CollectionCentre.findOne({ centreId: payload.centreId }).lean();
    if (!centre) {
      throw notFound(`Collection centre ${payload.centreId} not found.`);
    }

    const result = await runIdempotent({
      req,
      routeFingerprint: 'POST:/api/inventories/adjustments',
      requireKey: false,
      execute: async (idemCtx) =>
        runInTransaction(async (session) => {
          const referenceId = `ADJ-${crypto.randomUUID().slice(0, 8)}`;
          const { inventory, ledger } = await adjustAvailableStock(
            {
              centreId: payload.centreId,
              itemType: payload.itemType,
              deltaQuantity: payload.deltaQuantity,
              referenceId,
              actorId: req.user._id,
              note: payload.reason
            },
            session
          );

          await recordAudit(
            {
              eventType: payload.deltaQuantity > 0 ? 'INVENTORY_ADJUSTED_UP' : 'STOCK_WRITE_OFF',
              entityType: 'INVENTORY',
              entityId: `${payload.centreId}:${payload.itemType}`,
              quantity: Math.abs(payload.deltaQuantity),
              actorId: req.user._id,
              requestId: req.requestId,
              metadata: { deltaQuantity: payload.deltaQuantity, reason: payload.reason }
            },
            session
          );

          const responseBody = {
            success: true,
            message: 'Inventory adjusted.',
            data: { inventory, ledger }
          };

          if (idemCtx?.saveCompletedInsideTx) {
            await idemCtx.saveCompletedInsideTx({ statusCode: 200, responseBody }, session);
          }

          return { statusCode: 200, responseBody };
        })
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err) {
    return next(err);
  }
}

export async function listInventoryLedger(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    } else if (req.query.centreId) {
      filter.centreId = String(req.query.centreId).toUpperCase();
    }

    if (req.query.itemType) filter.itemType = String(req.query.itemType).toUpperCase();
    if (req.query.eventType) filter.eventType = String(req.query.eventType).toUpperCase();

    const [entries, total] = await Promise.all([
      InventoryLedger.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('actorId', 'name email role')
        .lean(),
      InventoryLedger.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { ledger: entries },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}
