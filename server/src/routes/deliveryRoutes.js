import express from 'express';
import {
  attachDeliveryProofEndpoint,
  cancelDeliveryEndpoint,
  claimDeliveryEndpoint,
  confirmDeliveryEndpoint,
  createDeliveryProofUrlEndpoint,
  getDeliveryById,
  listDeliveries,
  updateDeliveryStatusEndpoint
} from '../controllers/deliveryController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/', listDeliveries);
router.get('/:id', getDeliveryById);
router.post('/:id/claim', requireRole(USER_ROLES.VOLUNTEER), claimDeliveryEndpoint);
router.patch('/:id/status', requireRole(USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN), updateDeliveryStatusEndpoint);
router.post('/:id/cancel', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR, USER_ROLES.VOLUNTEER), cancelDeliveryEndpoint);
router.post('/:id/proof-url', requireRole(USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN), createDeliveryProofUrlEndpoint);
router.patch('/:id/proof', requireRole(USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN), attachDeliveryProofEndpoint);
router.post('/:id/confirm', requireRole(USER_ROLES.SHELTER, USER_ROLES.ADMIN), confirmDeliveryEndpoint);

export default router;
