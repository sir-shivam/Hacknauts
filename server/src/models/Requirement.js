import mongoose from 'mongoose';
import {
  ITEM_TYPES,
  RECONCILIATION_STATUS,
  REQUIREMENT_STATUS,
  URGENCY_LEVELS
} from '../constants/index.js';

const requirementSchema = new mongoose.Schema(
  {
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
    requestedQuantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'requestedQuantity must be an integer.'
      }
    },
    allocatedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    fulfilledQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    urgency: {
      type: String,
      required: true,
      enum: Object.values(URGENCY_LEVELS)
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(REQUIREMENT_STATUS),
      default: REQUIREMENT_STATUS.OPEN
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    neededByDate: {
      type: Date,
      default: null
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    reconciliationStatus: {
      type: String,
      required: true,
      enum: Object.values(RECONCILIATION_STATUS),
      default: RECONCILIATION_STATUS.NOT_REQUIRED
    },
    version: {
      type: Number,
      required: true,
      default: 0
    }
  },
  {
    timestamps: true,
    collection: 'requirements'
  }
);

requirementSchema.index({ status: 1, urgency: 1 });
requirementSchema.index({ shelterId: 1, itemType: 1 });
requirementSchema.index({ createdAt: 1 });

requirementSchema.virtual('remainingDemand').get(function remainingDemand() {
  return Math.max(0, this.requestedQuantity - this.allocatedQuantity - this.fulfilledQuantity);
});

requirementSchema.set('toJSON', { virtuals: true });
requirementSchema.set('toObject', { virtuals: true });

export const Requirement = mongoose.model('Requirement', requirementSchema);
