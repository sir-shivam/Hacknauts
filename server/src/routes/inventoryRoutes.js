import express from 'express';
import {
  createInventoryAdjustment,
  getInventorySummary,
  listInventories,
  listInventoryLedger
} from '../controllers/inventoryController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/', listInventories);
router.get('/summary', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), getInventorySummary);
router.post('/adjustments', requireRole(USER_ROLES.ADMIN), createInventoryAdjustment);
router.get('/ledger', requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR), listInventoryLedger);

export default router;
