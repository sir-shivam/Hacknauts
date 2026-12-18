import express from 'express';
import { getAuditLogById, listAuditLogs } from '../controllers/auditController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR));

router.get('/', listAuditLogs);
router.get('/:id', getAuditLogById);

export default router;
