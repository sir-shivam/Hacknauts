import express from 'express';
import {
  approveAllocationEndpoint,
  getAllocationBatchById,
  getAllocationById,
  listAllocations,
  proposeAllocationsEndpoint,
  rejectAllocationEndpoint,
  releaseAllocationEndpoint
} from '../controllers/allocationController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.post('/propose', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), proposeAllocationsEndpoint);
router.get('/', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER), listAllocations);
router.get('/:id', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.SHELTER), getAllocationById);
router.post('/:id/approve', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), approveAllocationEndpoint);
router.post('/:id/reject', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), rejectAllocationEndpoint);
router.post('/:id/release', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), releaseAllocationEndpoint);

export { getAllocationBatchById };
export default router;
