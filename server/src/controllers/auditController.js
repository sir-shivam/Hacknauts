import { USER_ROLES } from '../constants/index.js';
import { AuditLog } from '../models/index.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import { assertValidObjectId } from '../validators/index.js';

export async function listAuditLogs(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.eventType) filter.eventType = String(req.query.eventType).toUpperCase();
    if (req.query.entityType) filter.entityType = String(req.query.entityType).toUpperCase();
    if (req.query.entityId) filter.entityId = String(req.query.entityId);
    if (req.query.actorId) filter.actorId = req.query.actorId;
    if (req.query.startDate || req.query.endDate) {
      filter.timestamp = {};
      if (req.query.startDate) filter.timestamp.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.timestamp.$lte = new Date(req.query.endDate);
    }

    // Coordinators are scoped to records referencing their assigned centre
    if (req.user.role === USER_ROLES.COORDINATOR) {
      const centreId = req.user.assignedCentreId;
      filter.$or = [
        { entityId: { $regex: `^${centreId}(:|$)` } },
        { 'metadata.centreId': centreId }
      ];
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .populate('actorId', 'name email role')
        .lean(),
      AuditLog.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { auditLogs: logs },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLogById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'audit log id');
    const log = await AuditLog.findById(req.params.id)
      .populate('actorId', 'name email role')
      .lean();

    if (!log) {
      throw notFound('Audit log not found.');
    }

    if (req.user.role === USER_ROLES.COORDINATOR) {
      const centreId = req.user.assignedCentreId;
      const matchesCentre =
        String(log.entityId).startsWith(centreId) || log.metadata?.centreId === centreId;
      if (!matchesCentre) {
        throw forbidden('Coordinators can only view audit logs for their assigned centre.');
      }
    }

    return sendSuccess(res, { data: { auditLog: log } });
  } catch (err) {
    return next(err);
  }
}
