import { USER_ROLES } from '../constants/index.js';
import { Allocation, AllocationBatch } from '../models/index.js';
import {
  approveAllocation,
  generateAllocationProposals,
  rejectAllocation,
  releaseAllocation
} from '../services/allocationService.js';
import { runIdempotent } from '../services/idempotencyService.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import { assertValidObjectId } from '../validators/index.js';

export async function proposeAllocationsEndpoint(req, res, next) {
  try {
    const result = await generateAllocationProposals({
      user: req.user,
      filters: req.body || {},
      requestId: req.requestId
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Allocation proposals generated.',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAllocations(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    } else if (req.user.role === USER_ROLES.SHELTER) {
      filter.shelterId = req.user.assignedShelterId;
    } else {
      if (req.query.centreId) filter.centreId = String(req.query.centreId).toUpperCase();
      if (req.query.shelterId) filter.shelterId = String(req.query.shelterId).toUpperCase();
    }

    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.batchId) filter.batchId = req.query.batchId;
    if (req.query.itemType) filter.itemType = String(req.query.itemType).toUpperCase();

    const [allocations, total] = await Promise.all([
      Allocation.find(filter)
        .sort({ createdAt: -1, priorityRank: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Allocation.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { allocations },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAllocationById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'allocation id');
    const allocation = await Allocation.findById(req.params.id).lean();
    if (!allocation) {
      throw notFound('Allocation not found.');
    }

    if (
      req.user.role === USER_ROLES.COORDINATOR &&
      allocation.centreId !== req.user.assignedCentreId
    ) {
      throw forbidden('You can only view allocations for your assigned centre.');
    }
    if (
      req.user.role === USER_ROLES.SHELTER &&
      allocation.shelterId !== req.user.assignedShelterId
    ) {
      throw forbidden('You can only view allocations for your assigned shelter.');
    }

    return sendSuccess(res, { data: { allocation } });
  } catch (err) {
    return next(err);
  }
}

export async function getAllocationBatchById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'batch id');
    const batch = await AllocationBatch.findById(req.params.id).lean();
    if (!batch) {
      throw notFound('Allocation batch not found.');
    }

    const filter = { batchId: batch._id };
    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    }

    const allocations = await Allocation.find(filter).sort({ priorityRank: 1 }).lean();
    return sendSuccess(res, {
      data: { batch, allocations }
    });
  } catch (err) {
    return next(err);
  }
}

export async function approveAllocationEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'allocation id');
    const outcome = await runIdempotent({
      req,
      routeFingerprint: `POST:/api/allocations/${req.params.id}/approve`,
      requireKey: true,
      execute: (idemCtx) =>
        approveAllocation({
          allocationId: req.params.id,
          user: req.user,
          rawIdempotencyKey: idemCtx.rawKey,
          saveCompletedInsideTx: idemCtx.saveCompletedInsideTx,
          requestId: req.requestId
        })
    });

    return res.status(outcome.statusCode).json(outcome.body);
  } catch (err) {
    return next(err);
  }
}

export async function rejectAllocationEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'allocation id');
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Rejected by coordinator';

    const allocation = await rejectAllocation({
      allocationId: req.params.id,
      user: req.user,
      reason,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Allocation proposal rejected.',
      data: { allocation }
    });
  } catch (err) {
    return next(err);
  }
}

export async function releaseAllocationEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'allocation id');
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Manual cancellation before pickup';

    const result = await releaseAllocation({
      allocationId: req.params.id,
      user: req.user,
      reason,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Allocation reservation released.',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}
