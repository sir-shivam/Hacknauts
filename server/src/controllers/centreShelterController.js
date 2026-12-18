import mongoose from 'mongoose';
import { USER_ROLES } from '../constants/index.js';
import { CollectionCentre, Shelter } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import { assertNonEmptyString, validateLocation } from '../validators/index.js';

function buildCentreOrShelterQuery(idOrCode, codeField) {
  if (mongoose.Types.ObjectId.isValid(idOrCode)) {
    return { $or: [{ _id: idOrCode }, { [codeField]: String(idOrCode).toUpperCase() }] };
  }
  return { [codeField]: String(idOrCode).toUpperCase() };
}

export async function createCentre(req, res, next) {
  try {
    const centreId = assertNonEmptyString(req.body.centreId, 'centreId').toUpperCase();
    const name = assertNonEmptyString(req.body.name, 'name');
    const address = assertNonEmptyString(req.body.address, 'address');
    const location = validateLocation(req.body.location);

    const existing = await CollectionCentre.findOne({ centreId }).lean();
    if (existing) {
      throw conflict('DUPLICATE_CENTRE', `Centre ${centreId} already exists.`);
    }

    const centre = await CollectionCentre.create({
      centreId,
      name,
      address,
      location,
      managerId: req.body.managerId || null,
      isActive: true
    });

    await recordAudit({
      eventType: 'CENTRE_CREATED',
      entityType: 'CENTRE',
      entityId: centre.centreId,
      actorId: req.user._id,
      requestId: req.requestId
    });

    return sendSuccess(res, { statusCode: 201, data: { centre } });
  } catch (err) {
    return next(err);
  }
}

export async function listCentres(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    }
    if (req.query.isActive !== undefined) {
      filter.isActive = req.query.isActive === 'true';
    }

    const [centres, total] = await Promise.all([
      CollectionCentre.find(filter).sort({ centreId: 1 }).skip(skip).limit(limit).lean(),
      CollectionCentre.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { centres },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCentreById(req, res, next) {
  try {
    const centre = await CollectionCentre.findOne(
      buildCentreOrShelterQuery(req.params.id, 'centreId')
    ).lean();
    if (!centre) {
      throw notFound('Collection centre not found.');
    }
    if (
      req.user.role === USER_ROLES.COORDINATOR &&
      centre.centreId !== req.user.assignedCentreId
    ) {
      throw forbidden('You can only view your assigned collection centre.');
    }
    return sendSuccess(res, { data: { centre } });
  } catch (err) {
    return next(err);
  }
}

export async function updateCentre(req, res, next) {
  try {
    const updates = {};
    if (req.body.name !== undefined) updates.name = assertNonEmptyString(req.body.name, 'name');
    if (req.body.address !== undefined) updates.address = assertNonEmptyString(req.body.address, 'address');
    if (req.body.location !== undefined) updates.location = validateLocation(req.body.location);
    if (req.body.managerId !== undefined) updates.managerId = req.body.managerId || null;

    const centre = await CollectionCentre.findOneAndUpdate(
      buildCentreOrShelterQuery(req.params.id, 'centreId'),
      { $set: updates },
      { new: true }
    ).lean();

    if (!centre) {
      throw notFound('Collection centre not found.');
    }
    return sendSuccess(res, { data: { centre } });
  } catch (err) {
    return next(err);
  }
}

export async function updateCentreStatus(req, res, next) {
  try {
    if (typeof req.body.isActive !== 'boolean') {
      throw badRequest('VALIDATION_ERROR', 'isActive boolean is required.');
    }
    const centre = await CollectionCentre.findOneAndUpdate(
      buildCentreOrShelterQuery(req.params.id, 'centreId'),
      { $set: { isActive: req.body.isActive } },
      { new: true }
    ).lean();
    if (!centre) {
      throw notFound('Collection centre not found.');
    }
    return sendSuccess(res, { data: { centre } });
  } catch (err) {
    return next(err);
  }
}

export async function createShelter(req, res, next) {
  try {
    const shelterId = assertNonEmptyString(req.body.shelterId, 'shelterId').toUpperCase();
    const name = assertNonEmptyString(req.body.name, 'name');
    const address = assertNonEmptyString(req.body.address, 'address');
    const location = validateLocation(req.body.location);

    const capacity = req.body.capacity !== undefined ? Number(req.body.capacity) : undefined;
    const currentOccupancy =
      req.body.currentOccupancy !== undefined ? Number(req.body.currentOccupancy) : undefined;

    if (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 0)) {
      throw badRequest('VALIDATION_ERROR', 'capacity must be a non-negative integer.');
    }
    if (
      currentOccupancy !== undefined &&
      (!Number.isInteger(currentOccupancy) || currentOccupancy < 0)
    ) {
      throw badRequest('VALIDATION_ERROR', 'currentOccupancy must be a non-negative integer.');
    }
    if (capacity !== undefined && currentOccupancy !== undefined && currentOccupancy > capacity) {
      throw badRequest('VALIDATION_ERROR', 'currentOccupancy cannot exceed capacity.');
    }

    const existing = await Shelter.findOne({ shelterId }).lean();
    if (existing) {
      throw conflict('DUPLICATE_SHELTER', `Shelter ${shelterId} already exists.`);
    }

    const shelter = await Shelter.create({
      shelterId,
      name,
      address,
      location,
      capacity,
      currentOccupancy,
      contactId: req.body.contactId || null,
      isActive: true
    });

    await recordAudit({
      eventType: 'SHELTER_CREATED',
      entityType: 'SHELTER',
      entityId: shelter.shelterId,
      actorId: req.user._id,
      requestId: req.requestId
    });

    return sendSuccess(res, { statusCode: 201, data: { shelter } });
  } catch (err) {
    return next(err);
  }
}

export async function listShelters(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.user.role === USER_ROLES.SHELTER) {
      filter.shelterId = req.user.assignedShelterId;
    }
    if (req.query.isActive !== undefined) {
      filter.isActive = req.query.isActive === 'true';
    }

    const [shelters, total] = await Promise.all([
      Shelter.find(filter).sort({ shelterId: 1 }).skip(skip).limit(limit).lean(),
      Shelter.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { shelters },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getShelterById(req, res, next) {
  try {
    const shelter = await Shelter.findOne(
      buildCentreOrShelterQuery(req.params.id, 'shelterId')
    ).lean();
    if (!shelter) {
      throw notFound('Shelter not found.');
    }
    if (req.user.role === USER_ROLES.SHELTER && shelter.shelterId !== req.user.assignedShelterId) {
      throw forbidden('You can only view your assigned shelter.');
    }
    return sendSuccess(res, { data: { shelter } });
  } catch (err) {
    return next(err);
  }
}

export async function updateShelter(req, res, next) {
  try {
    const shelter = await Shelter.findOne(
      buildCentreOrShelterQuery(req.params.id, 'shelterId')
    );
    if (!shelter) {
      throw notFound('Shelter not found.');
    }

    if (req.body.name !== undefined) shelter.name = assertNonEmptyString(req.body.name, 'name');
    if (req.body.address !== undefined) shelter.address = assertNonEmptyString(req.body.address, 'address');
    if (req.body.location !== undefined) shelter.location = validateLocation(req.body.location);
    if (req.body.capacity !== undefined) shelter.capacity = Number(req.body.capacity);
    if (req.body.currentOccupancy !== undefined) {
      shelter.currentOccupancy = Number(req.body.currentOccupancy);
    }
    if (req.body.contactId !== undefined) shelter.contactId = req.body.contactId || null;

    await shelter.save();
    return sendSuccess(res, { data: { shelter } });
  } catch (err) {
    return next(err);
  }
}

export async function updateShelterStatus(req, res, next) {
  try {
    if (typeof req.body.isActive !== 'boolean') {
      throw badRequest('VALIDATION_ERROR', 'isActive boolean is required.');
    }
    const shelter = await Shelter.findOneAndUpdate(
      buildCentreOrShelterQuery(req.params.id, 'shelterId'),
      { $set: { isActive: req.body.isActive } },
      { new: true }
    ).lean();
    if (!shelter) {
      throw notFound('Shelter not found.');
    }
    return sendSuccess(res, { data: { shelter } });
  } catch (err) {
    return next(err);
  }
}
