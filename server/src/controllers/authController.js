import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { USER_ROLES } from '../constants/index.js';
import { getJwtSecret } from '../middleware/auth.js';
import { User } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import {
  assertValidObjectId,
  validateAdminCreateUserBody,
  validateRegisterBody
} from '../validators/index.js';

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

export async function registerVolunteer(req, res, next) {
  try {
    const { name, email, password, phone } = validateRegisterBody(req.body);
    const existing = await User.findOne({ email }).lean();
    if (existing) {
      throw conflict('EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Public self-registration may ONLY create VOLUNTEER accounts (never trust client role)
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: USER_ROLES.VOLUNTEER,
      phone,
      isActive: true
    });

    await recordAudit({
      eventType: 'USER_REGISTERED',
      entityType: 'USER',
      entityId: user._id,
      actorId: user._id,
      requestId: req.requestId,
      metadata: { role: user.role }
    });

    const token = signToken(user);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Volunteer account registered successfully.',
      data: {
        token,
        user: user.toSafeObject()
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      throw badRequest('VALIDATION_ERROR', 'Email and password are required.');
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      throw forbidden('Account is deactivated.', 'ACCOUNT_DISABLED');
    }

    const matched = await bcrypt.compare(password, user.passwordHash);
    if (!matched) {
      throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    return sendSuccess(res, {
      message: 'Login successful.',
      data: {
        token,
        user: user.toSafeObject()
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res) {
  return sendSuccess(res, {
    data: { user: req.user }
  });
}

export async function createUserByAdmin(req, res, next) {
  try {
    const payload = validateAdminCreateUserBody(req.body);
    const existing = await User.findOne({ email: payload.email }).lean();
    if (existing) {
      throw conflict('EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const user = await User.create({
      name: payload.name,
      email: payload.email,
      passwordHash,
      role: payload.role,
      phone: payload.phone,
      assignedCentreId: payload.role === USER_ROLES.COORDINATOR ? payload.assignedCentreId : null,
      assignedShelterId: payload.role === USER_ROLES.SHELTER ? payload.assignedShelterId : null,
      isActive: true
    });

    await recordAudit({
      eventType: 'USER_CREATED',
      entityType: 'USER',
      entityId: user._id,
      actorId: req.user._id,
      requestId: req.requestId,
      metadata: {
        role: user.role,
        assignedCentreId: user.assignedCentreId,
        assignedShelterId: user.assignedShelterId
      }
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'User created successfully.',
      data: { user: user.toSafeObject() }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listUsers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.role) {
      filter.role = req.query.role;
    }
    if (req.query.isActive !== undefined) {
      filter.isActive = req.query.isActive === 'true';
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { users },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getUserById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'user id');
    const user = await User.findById(req.params.id).lean();
    if (!user) {
      throw notFound('User not found.');
    }
    return sendSuccess(res, { data: { user } });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserStatus(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'user id');
    if (typeof req.body.isActive !== 'boolean') {
      throw badRequest('VALIDATION_ERROR', 'isActive boolean is required.');
    }
    if (String(req.params.id) === String(req.user._id) && !req.body.isActive) {
      throw badRequest('CANNOT_DISABLE_SELF', 'You cannot deactivate your own admin account.');
    }

    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive: req.body.isActive } },
      { new: true }
    ).lean();

    if (!updated) {
      throw notFound('User not found.');
    }

    await recordAudit({
      eventType: 'USER_STATUS_UPDATED',
      entityType: 'USER',
      entityId: updated._id,
      actorId: req.user._id,
      requestId: req.requestId,
      metadata: { isActive: updated.isActive }
    });

    return sendSuccess(res, {
      message: `User ${updated.isActive ? 'activated' : 'deactivated'}.`,
      data: { user: updated }
    });
  } catch (err) {
    return next(err);
  }
}
