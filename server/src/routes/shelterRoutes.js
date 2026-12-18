import express from 'express';
import {
  createShelter,
  getShelterById,
  listShelters,
  updateShelter,
  updateShelterStatus
} from '../controllers/centreShelterController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.post('/', requireRole(USER_ROLES.ADMIN), createShelter);
router.get('/', listShelters);
router.get('/:id', getShelterById);
router.patch('/:id', requireRole(USER_ROLES.ADMIN), updateShelter);
router.patch('/:id/status', requireRole(USER_ROLES.ADMIN), updateShelterStatus);

export default router;
