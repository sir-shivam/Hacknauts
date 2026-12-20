import { DELIVERY_STATUS, USER_ROLES } from '../constants/index.js';
import { Delivery } from '../models/index.js';
import {
  attachDeliveryProof,
  cancelPrePickupDelivery,
  claimDelivery,
  confirmDeliveryReceipt,
  transitionDeliveryStatus
} from '../services/deliveryService.js';
import { runIdempotent } from '../services/idempotencyService.js';
import { generateProofUploadUrl, generateProofViewUrl } from '../services/s3Service.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import { assertValidObjectId, validateDeliveryStatusBody } from '../validators/index.js';

export async function listDeliveries(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === USER_ROLES.VOLUNTEER) {
      if (req.query.mine === 'true') {
        filter.volunteerId = req.user._id;
      } else if (req.query.status === DELIVERY_STATUS.AVAILABLE) {
        filter.status = DELIVERY_STATUS.AVAILABLE;
      } else {
        filter.$or = [{ status: DELIVERY_STATUS.AVAILABLE }, { volunteerId: req.user._id }];
      }
    } else if (req.user.role === USER_ROLES.SHELTER) {
      filter.shelterId = req.user.assignedShelterId;
    } else if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    }

    if (req.query.status && !(req.user.role === USER_ROLES.VOLUNTEER && req.query.status === DELIVERY_STATUS.AVAILABLE)) {
      filter.status = String(req.query.status).toUpperCase();
    }

    const [deliveries, total] = await Promise.all([
      Delivery.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('volunteerId', 'name email phone')
        .lean(),
      Delivery.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { deliveries },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDeliveryById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const delivery = await Delivery.findById(req.params.id)
      .populate('volunteerId', 'name email phone')
      .lean();

    if (!delivery) {
      throw notFound('Delivery not found.');
    }

    if (
      req.user.role === USER_ROLES.COORDINATOR &&
      delivery.centreId !== req.user.assignedCentreId
    ) {
      throw forbidden('You can only view deliveries for your assigned centre.');
    }
    if (
      req.user.role === USER_ROLES.SHELTER &&
      delivery.shelterId !== req.user.assignedShelterId
    ) {
      throw forbidden('You can only view deliveries addressed to your assigned shelter.');
    }
    if (
      req.user.role === USER_ROLES.VOLUNTEER &&
      delivery.status !== DELIVERY_STATUS.AVAILABLE &&
      String(delivery.volunteerId?._id || delivery.volunteerId) !== String(req.user._id)
    ) {
      throw forbidden('Volunteers can only view available jobs or their own deliveries.');
    }

    const proofViewUrl = delivery.proofObjectKey
      ? await generateProofViewUrl(delivery.proofObjectKey)
      : null;

    return sendSuccess(res, {
      data: {
        delivery: {
          ...delivery,
          proofViewUrl
        }
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function claimDeliveryEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const outcome = await runIdempotent({
      req,
      routeFingerprint: `POST:/api/deliveries/${req.params.id}/claim`,
      requireKey: true,
      execute: (idemCtx) =>
        claimDelivery({
          deliveryId: req.params.id,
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

export async function updateDeliveryStatusEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const { status } = validateDeliveryStatusBody(req.body);
    const result = await transitionDeliveryStatus({
      deliveryId: req.params.id,
      nextStatus: status,
      user: req.user,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: `Delivery updated to ${status}.`,
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function cancelDeliveryEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Cancelled before pickup';

    const result = await cancelPrePickupDelivery({
      deliveryId: req.params.id,
      user: req.user,
      reason,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Delivery cancelled and reserved stock released.',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function createDeliveryProofUrlEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const delivery = await Delivery.findById(req.params.id).lean();
    if (!delivery) {
      throw notFound('Delivery not found.');
    }
    if (
      req.user.role === USER_ROLES.VOLUNTEER &&
      String(delivery.volunteerId) !== String(req.user._id)
    ) {
      throw forbidden('You can only upload proof for your own assigned deliveries.');
    }

    const proof = await generateProofUploadUrl({
      deliveryId: req.params.id,
      fileName: req.body?.fileName,
      contentType: req.body?.contentType
    });

    return sendSuccess(res, { data: proof });
  } catch (err) {
    return next(err);
  }
}

export async function attachDeliveryProofEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const result = await attachDeliveryProof({
      deliveryId: req.params.id,
      proofObjectKey: req.body?.proofObjectKey,
      user: req.user,
      requestId: req.requestId
    });

    return sendSuccess(res, {
      message: 'Delivery proof attached.',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

export async function confirmDeliveryEndpoint(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'delivery id');
    const proofObjectKey =
      typeof req.body?.proofObjectKey === 'string' && req.body.proofObjectKey.trim()
        ? req.body.proofObjectKey.trim()
        : null;

    const outcome = await runIdempotent({
      req,
      routeFingerprint: `POST:/api/deliveries/${req.params.id}/confirm`,
      requireKey: false,
      execute: (idemCtx) =>
        confirmDeliveryReceipt({
          deliveryId: req.params.id,
          user: req.user,
          proofObjectKey,
          saveCompletedInsideTx: idemCtx?.saveCompletedInsideTx,
          requestId: req.requestId
        })
    });

    return res.status(outcome.statusCode).json(outcome.body);
  } catch (err) {
    return next(err);
  }
}
