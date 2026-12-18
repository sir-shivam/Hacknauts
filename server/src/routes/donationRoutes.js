import express from 'express';
import {
  createDonation,
  getDonationById,
  listDonations
} from '../controllers/donationController.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireRole(USER_ROLES.ADMIN, USER_ROLES.COORDINATOR));

router.post('/', createDonation);
router.get('/', listDonations);
router.get('/:id', getDonationById);

export default router;
