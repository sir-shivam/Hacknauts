import { REQUIREMENT_STATUS, URGENCY_PRIORITY, USER_ROLES } from '../constants/index.js';
import { Requirement, Shelter } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import {
  cancelRequirementSafely,
  runManualReconciliation,
  updateRequirementAndReconcile
} from '../services/requirementService.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import {
  assertValidObjectId,
  validateCreateRequirementBody,
  validateUpdateRequirementBody
} from '../validators/index.js';

export async function createRequirement(req, res, next) {
  try {
    const payload = validateCreateRequirementBody(req.body);
    // For SHELTER role, always derive shelterId from authenticated user
    const targetShelterId =
      req.user.role === USER_ROLES.SHELTER
        ? req.user.assignedShelterId
        : payload.shelterId;

    if (!targetShelterId) {
      throw badRequest('VALIDATION_ERROR', 'shelterId is required.');
    }

    const shelter = await Shelter.findOne({ shelterId: targetShelterId }).lean();
    if (!shelter) {
      throw notFound(`Shelter ${targetShelterId} not found.`);
    }
    if (!shelter.isActive) {
      throw badRequest('SHELTER_INACTIVE', `Shelter ${targetShelterId} is inactive.`);
    }

    const requirement = await Requirement.create({
      shelterId: targetShelterId,
      itemType: payload.itemType,
      requestedQuantity: payload.requestedQuantity,
      urgency: payload.urgency,
      neededByDate: payload.neededByDate,
      notes: payload.notes,
      status: REQUIREMENT_STATUS.OPEN,
      createdBy: req.user._id
    });

    await recordAudit({
      eventType: 'REQUIREMENT_CREATED',
      entityType: 'REQUIREMENT',
      entityId: requirement._id,
      quantity: requirement.requestedQuantity,
      actorId: req.user._id,
      requestId: req.requestId,
      metadata: {
        shelterId: requirement.shelterId,
        itemType: requirement.itemType,
        urgency: requirement.urgency
      }
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Shelter requirement created.',
      data: { requirement }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listRequirements(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === USER_ROLES.SHELTER) {
      filter.shelterId = req.user.assignedShelterId;
    } else if (req.query.shelterId) {
      filter.shelterId = String(req.query.shelterId).toUpperCase();
    }

    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.urgency) filter.urgency = String(req.query.urgency).toUpperCase();
    if (req.query.itemType) filter.itemType = String(req.query.itemType).toUpperCase();

    const allMatching = await Requirement.find(filter).lean();

    // Deterministic sort: CRITICAL -> HIGH -> MEDIUM -> LOW, neededByDate asc, createdAt asc
    allMatching.sort((a, b) => {
      const ra = URGENCY_PRIORITY[a.urgency] ?? 99;
      const rb = URGENCY_PRIORITY[b.urgency] ?? 99;
      if (ra !== rb) return ra - rb;
      const hasA = Boolean(a.neededByDate);
      const hasB = Boolean(b.neededByDate);
      if (hasA !== hasB) return hasA ? -1 : 1;
      if (hasA && hasB) {
        const diff = new Date(a.neededByDate).getTime() - new Date(b.neededByDate).getTime();
        if (diff !== 0) return diff;
      }
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const total = allMatching.length;
    const requirements = allMatching.slice(skip, skip + limit).map((r) => ({
      ...r,
      remainingDemand: Math.max(0, r.requestedQuantity - r.allocatedQuantity - r.fulfilledQuantity)
    }));

    return sendSuccess(res, {
      data: { requirements },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getRequirementById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'requirement id');
    const reqDoc = await Requirement.findById(req.params.id).lean();
    if (!reqDoc) {
      throw notFound('Requirement not found.');
    }
    if (
      req.user.role === USER_ROLES.SHELTER &&
      reqDoc.shelterId !== req.user.assignedShelterId
    ) {
      throw forbidden('You can only view requirements for your assigned shelter.');
    }
    return sendSuccess(res, {
      data: {
        requirement: {
          ...reqDoc,
          remainingDemand: Math.max(
            0,
            reqDoc.requestedQuantity - reqDoc.allocatedQuantity - reqDoc.fulfilledQuantity
          )
        }
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateRequirement(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'requirement id');
    const updates = validateUpdateRequirementBody(req.body);
    const result = await updateRequirementAndReconcile({
      requirementId: req.params.id,
      updates,
      user: req.user,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Requirement updated.',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function reconcileRequirementEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'requirement id');
    const result = await runManualReconciliation({
      requirementId: req.params.id,
      user: req.user,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Requirement reconciliation completed.',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function cancelRequirementEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'requirement id');
    const reason = typeof req.body.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Cancelled by admin';

    const requirement = await cancelRequirementSafely({
      requirementId: req.params.id,
      user: req.user,
      reason,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Requirement cancelled and pre-pickup allocations released.',
      data: { requirement }
    });
  } catch (err) {
    return next(err);
  }
}
