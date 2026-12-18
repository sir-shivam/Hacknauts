import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { forbidden, unauthorized } from '../utils/errors.js';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable must be set.');
  }
  return secret;
}

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.get('Authorization') || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return next(unauthorized('Bearer token is missing.'));
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).lean();

    if (!user) {
      return next(unauthorized('Account no longer exists.'));
    }
    if (!user.isActive) {
      return next(forbidden('Your account has been deactivated.', 'ACCOUNT_DISABLED'));
    }

    req.user = {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone || null,
      assignedCentreId: user.assignedCentreId || null,
      assignedShelterId: user.assignedShelterId || null,
      isActive: user.isActive
    };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return next(unauthorized('Invalid or expired authentication token.'));
    }
    return next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        forbidden(`Role ${req.user.role} is not permitted to perform this action.`)
      );
    }
    return next();
  };
}
