import express from 'express';
import {
  adminDashboardEndpoint,
  coordinatorDashboardEndpoint,
  shelterDashboardEndpoint,
  volunteerDashboardEndpoint
} from '../controllers/dashboardController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/admin', requireRole(USER_ROLES.ADMIN), adminDashboardEndpoint);
router.get('/coordinator', requireRole(USER_ROLES.COORDINATOR), coordinatorDashboardEndpoint);
router.get('/shelter', requireRole(USER_ROLES.SHELTER), shelterDashboardEndpoint);
router.get('/volunteer', requireRole(USER_ROLES.VOLUNTEER), volunteerDashboardEndpoint);

export default router;
