import express from 'express';
import rateLimit from 'express-rate-limit';
import { getMe, login, registerVolunteer } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many authentication attempts. Please try again shortly.'
    }
  }
});

router.post('/register', authLimiter, registerVolunteer);
router.post('/login', authLimiter, login);
router.get('/me', authenticate, getMe);

export default router;
