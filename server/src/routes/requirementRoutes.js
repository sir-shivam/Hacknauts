import express from 'express';
import {
  cancelRequirementEndpoint,
  createRequirement,
  getRequirementById,
  listRequirements,
  reconcileRequirementEndpoint,
  updateRequirement
} from '../controllers/requirementController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.post('/', requireRole(USER_ROLES.ADMIN, USER_ROLES.SHELTER), createRequirement);
router.get('/', listRequirements);
router.get('/:id', getRequirementById);
router.patch('/:id', requireRole(USER_ROLES.ADMIN, USER_ROLES.SHELTER), updateRequirement);
router.post('/:id/reconcile', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), reconcileRequirementEndpoint);
router.post('/:id/cancel', requireRole(USER_ROLES.ADMIN), cancelRequirementEndpoint);

export default router;
