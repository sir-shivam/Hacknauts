import mongoose from 'mongoose';
import { DELIVERY_STATUS, ITEM_TYPES } from '../constants/index.js';

const deliverySchema = new mongoose.Schema(
  {
    allocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Allocation',
      required: true,
      unique: true
    },
    centreId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    shelterId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    itemType: {
      type: String,
      required: true,
      enum: Object.values(ITEM_TYPES)
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    volunteerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(DELIVERY_STATUS),
      default: DELIVERY_STATUS.AVAILABLE
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true
    },
    proofObjectKey: {
      type: String,
      default: null
    },
    assignedAt: {
      type: Date,
      default: null
    },
    pickedUpAt: {
      type: Date,
      default: null
    },
    inTransitAt: {
      type: Date,
      default: null
    },
    deliveredAt: {
      type: Date,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    cancellationReason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    collection: 'deliveries'
  }
);

deliverySchema.index({ status: 1, volunteerId: 1 });
deliverySchema.index({ shelterId: 1 });
deliverySchema.index({ centreId: 1 });

export const Delivery = mongoose.model('Delivery', deliverySchema);
