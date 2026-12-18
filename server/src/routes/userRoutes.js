import express from 'express';
import {
  createUserByAdmin,
  getUserById,
  listUsers,
  updateUserStatus
} from '../controllers/authController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireRole(USER_ROLES.ADMIN));

router.post('/', createUserByAdmin);
router.get('/', listUsers);
router.get('/:id', getUserById);
router.patch('/:id/status', updateUserStatus);

export default router;
