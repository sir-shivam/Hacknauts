import mongoose from 'mongoose';
import { ALLOCATION_STATUS, ITEM_TYPES } from '../constants/index.js';

const allocationSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AllocationBatch',
      required: true
    },
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true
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
    priorityRank: {
      type: Number,
      required: true,
      min: 1
    },
    distanceKm: {
      type: Number,
      default: null
    },
    reason: {
      type: String,
      required: true,
      trim: true
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(ALLOCATION_STATUS),
      default: ALLOCATION_STATUS.PROPOSED
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    approvedAt: {
      type: Date,
      default: null
    },
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    releasedAt: {
      type: Date,
      default: null
    },
    releaseReason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    collection: 'allocations'
  }
);

allocationSchema.index({ requirementId: 1, status: 1 });
allocationSchema.index({ centreId: 1 });
allocationSchema.index({ shelterId: 1 });
allocationSchema.index({ batchId: 1 });
allocationSchema.index({ status: 1 });

export const Allocation = mongoose.model('Allocation', allocationSchema);
