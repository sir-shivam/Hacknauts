import { USER_ROLES } from '../constants/index.js';
import { CollectionCentre, Donation } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { runIdempotent } from '../services/idempotencyService.js';
import { addDonationStock } from '../services/inventoryService.js';
import { runInTransaction } from '../services/transactionService.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../utils/response.js';
import { assertValidObjectId, validateDonationBody } from '../validators/index.js';

export async function createDonation(req, res, next) {
  try {
    const payload = validateDonationBody(req.body);

    if (req.user.role === USER_ROLES.COORDINATOR) {
      if (!req.user.assignedCentreId || payload.centreId !== req.user.assignedCentreId) {
        throw forbidden('Coordinators can only register donations for their assigned centre.');
      }
    }

    const centre = await CollectionCentre.findOne({ centreId: payload.centreId }).lean();
    if (!centre) {
      throw notFound(`Collection centre ${payload.centreId} not found.`);
    }
    if (!centre.isActive) {
      throw badRequest('CENTRE_INACTIVE', `Collection centre ${payload.centreId} is inactive.`);
    }

    const result = await runIdempotent({
      req,
      routeFingerprint: 'POST:/api/donations',
      requireKey: false,
      execute: async (idemCtx) =>
        runInTransaction(async (session) => {
          const [donation] = await Donation.create(
            [
              {
                centreId: payload.centreId,
                itemType: payload.itemType,
                quantity: payload.quantity,
                donorName: payload.donorName,
                condition: payload.condition,
                notes: payload.notes,
                createdBy: req.user._id,
                receivedAt: new Date()
              }
            ],
            { session }
          );

          const { inventory, ledger } = await addDonationStock(
            {
              centreId: payload.centreId,
              itemType: payload.itemType,
              quantity: payload.quantity,
              referenceId: donation._id,
              actorId: req.user._id,
              note: `Donation from ${payload.donorName}`
            },
            session
          );

          await recordAudit(
            {
              eventType: 'DONATION_RECORDED',
              entityType: 'DONATION',
              entityId: donation._id,
              quantity: donation.quantity,
              actorId: req.user._id,
              requestId: req.requestId,
              metadata: {
                centreId: donation.centreId,
                itemType: donation.itemType,
                donorName: donation.donorName
              }
            },
            session
          );

          const responseBody = {
            success: true,
            message: 'Donation registered and inventory updated.',
            data: { donation, inventory, ledger }
          };

          if (idemCtx?.saveCompletedInsideTx) {
            await idemCtx.saveCompletedInsideTx({ statusCode: 201, responseBody }, session);
          }

          return { statusCode: 201, responseBody };
        })
    });

    return res.status(result.statusCode).json(result.body);
  } catch (err) {
    return next(err);
  }
}

export async function listDonations(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === USER_ROLES.COORDINATOR) {
      filter.centreId = req.user.assignedCentreId;
    } else if (req.query.centreId) {
      filter.centreId = String(req.query.centreId).toUpperCase();
    }

    if (req.query.itemType) {
      filter.itemType = String(req.query.itemType).toUpperCase();
    }
    if (req.query.startDate || req.query.endDate) {
      filter.receivedAt = {};
      if (req.query.startDate) filter.receivedAt.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.receivedAt.$lte = new Date(req.query.endDate);
    }

    const [donations, total] = await Promise.all([
      Donation.find(filter)
        .sort({ receivedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'name email role')
        .lean(),
      Donation.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { donations },
      pagination: buildPaginationMeta({ page, limit, total })
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDonationById(req, res, next) {
  try {
    assertValidObjectId(req.params.id, 'donation id');
    const donation = await Donation.findById(req.params.id)
      .populate('createdBy', 'name email role')
      .lean();
    if (!donation) {
      throw notFound('Donation record not found.');
    }
    if (
      req.user.role === USER_ROLES.COORDINATOR &&
      donation.centreId !== req.user.assignedCentreId
    ) {
      throw forbidden('You can only view donations belonging to your assigned centre.');
    }
    return sendSuccess(res, { data: { donation } });
  } catch (err) {
    return next(err);
  }
}
