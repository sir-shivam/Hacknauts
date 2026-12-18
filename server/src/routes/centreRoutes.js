import express from 'express';
import {
  createCentre,
  getCentreById,
  listCentres,
  updateCentre,
  updateCentreStatus
} from '../controllers/centreShelterController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.post('/', requireRole(USER_ROLES.ADMIN), createCentre);
router.get('/', listCentres);
router.get('/:id', getCentreById);
router.patch('/:id', requireRole(USER_ROLES.ADMIN), updateCentre);
router.patch('/:id/status', requireRole(USER_ROLES.ADMIN), updateCentreStatus);

export default router;
