import mongoose from 'mongoose';
import {
  DELIVERY_STATUS,
  DONATION_CONDITIONS,
  ITEM_TYPES,
  URGENCY_LEVELS,
  USER_ROLES
} from '../constants/index.js';
import { badRequest } from '../utils/errors.js';

export function assertValidObjectId(id, label = 'id') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw badRequest('INVALID_OBJECT_ID', `Invalid ${label} format.`);
  }
}

export function assertNonEmptyString(val, field) {
  if (typeof val !== 'string' || !val.trim()) {
    throw badRequest('VALIDATION_ERROR', `${field} is required.`);
  }
  return val.trim();
}

export function assertPositiveInt(val, field) {
  if (typeof val !== 'number' || !Number.isInteger(val) || val < 1) {
    throw badRequest('VALIDATION_ERROR', `${field} must be a positive integer.`);
  }
  return val;
}

export function assertEnum(val, allowedObj, field) {
  const allowed = Object.values(allowedObj);
  if (!allowed.includes(val)) {
    throw badRequest('VALIDATION_ERROR', `${field} must be one of: ${allowed.join(', ')}.`);
  }
  return val;
}

export function validateLocation(loc) {
  if (loc === undefined || loc === null) return undefined;
  if (typeof loc !== 'object') {
    throw badRequest('VALIDATION_ERROR', 'location must be an object with lat and lng.');
  }
  const { lat, lng } = loc;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw badRequest('VALIDATION_ERROR', 'location coordinates must have lat in [-90,90] and lng in [-180,180].');
  }
  return { lat, lng };
}

export function validateRegisterBody(body) {
  const name = assertNonEmptyString(body.name, 'name');
  const email = assertNonEmptyString(body.email, 'email').toLowerCase();
  const password = assertNonEmptyString(body.password, 'password');
  if (password.length < 6) {
    throw badRequest('VALIDATION_ERROR', 'password must be at least 6 characters.');
  }
  const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined;
  return { name, email, password, phone };
}

export function validateAdminCreateUserBody(body) {
  const base = validateRegisterBody(body);
  const role = assertEnum(body.role, USER_ROLES, 'role');
  const assignedCentreId =
    typeof body.assignedCentreId === 'string' && body.assignedCentreId.trim()
      ? body.assignedCentreId.trim().toUpperCase()
      : null;
  const assignedShelterId =
    typeof body.assignedShelterId === 'string' && body.assignedShelterId.trim()
      ? body.assignedShelterId.trim().toUpperCase()
      : null;

  if (role === USER_ROLES.COORDINATOR && !assignedCentreId) {
    throw badRequest('VALIDATION_ERROR', 'assignedCentreId is required for COORDINATOR role.');
  }
  if (role === USER_ROLES.SHELTER && !assignedShelterId) {
    throw badRequest('VALIDATION_ERROR', 'assignedShelterId is required for SHELTER role.');
  }
  return { ...base, role, assignedCentreId, assignedShelterId };
}

export function validateDonationBody(body) {
  const centreId = assertNonEmptyString(body.centreId, 'centreId').toUpperCase();
  const itemType = assertEnum(body.itemType, ITEM_TYPES, 'itemType');
  const quantity = assertPositiveInt(Number(body.quantity), 'quantity');
  const donorName =
    typeof body.donorName === 'string' && body.donorName.trim()
      ? body.donorName.trim()
      : 'Anonymous';
  const condition = body.condition
    ? assertEnum(body.condition, DONATION_CONDITIONS, 'condition')
    : DONATION_CONDITIONS.GOOD;
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  return { centreId, itemType, quantity, donorName, condition, notes };
}

export function validateAdjustmentBody(body) {
  const centreId = assertNonEmptyString(body.centreId, 'centreId').toUpperCase();
  const itemType = assertEnum(body.itemType, ITEM_TYPES, 'itemType');
  const deltaQuantity = Number(body.deltaQuantity);
  if (!Number.isInteger(deltaQuantity) || deltaQuantity === 0) {
    throw badRequest('VALIDATION_ERROR', 'deltaQuantity must be a non-zero integer.');
  }
  const reason = assertNonEmptyString(body.reason, 'reason');
  return { centreId, itemType, deltaQuantity, reason };
}

export function validateCreateRequirementBody(body) {
  const itemType = assertEnum(body.itemType, ITEM_TYPES, 'itemType');
  const requestedQuantity = assertPositiveInt(Number(body.requestedQuantity), 'requestedQuantity');
  const urgency = assertEnum(body.urgency, URGENCY_LEVELS, 'urgency');
  const neededByDate = body.neededByDate ? new Date(body.neededByDate) : null;
  if (neededByDate && Number.isNaN(neededByDate.getTime())) {
    throw badRequest('VALIDATION_ERROR', 'neededByDate must be a valid ISO date.');
  }
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  const shelterId =
    typeof body.shelterId === 'string' && body.shelterId.trim()
      ? body.shelterId.trim().toUpperCase()
      : null;

  return { shelterId, itemType, requestedQuantity, urgency, neededByDate, notes };
}

export function validateUpdateRequirementBody(body) {
  const updates = {};
  if (body.requestedQuantity !== undefined) {
    updates.requestedQuantity = assertPositiveInt(Number(body.requestedQuantity), 'requestedQuantity');
  }
  if (body.urgency !== undefined) {
    updates.urgency = assertEnum(body.urgency, URGENCY_LEVELS, 'urgency');
  }
  if (body.neededByDate !== undefined) {
    if (body.neededByDate === null || body.neededByDate === '') {
      updates.neededByDate = null;
    } else {
      const parsed = new Date(body.neededByDate);
      if (Number.isNaN(parsed.getTime())) {
        throw badRequest('VALIDATION_ERROR', 'neededByDate must be a valid ISO date.');
      }
      updates.neededByDate = parsed;
    }
  }
  if (body.notes !== undefined) {
    updates.notes = String(body.notes).trim();
  }
  if (Object.keys(updates).length === 0) {
    throw badRequest('VALIDATION_ERROR', 'At least one updatable field must be provided.');
  }
  return updates;
}

export function validateDeliveryStatusBody(body) {
  const status = assertEnum(body.status, DELIVERY_STATUS, 'status');
  return { status };
}
