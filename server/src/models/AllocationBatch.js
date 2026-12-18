import mongoose from 'mongoose';
import { BATCH_STATUS, ITEM_TYPES, URGENCY_LEVELS } from '../constants/index.js';

const allocationBatchSchema = new mongoose.Schema(
  {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    strategy: {
      type: String,
      required: true,
      default: 'GREEDY_URGENCY_DISTANCE_V1'
    },
    filters: {
      itemTypes: [{ type: String, enum: Object.values(ITEM_TYPES) }],
      urgencyLevels: [{ type: String, enum: Object.values(URGENCY_LEVELS) }]
    },
    totalAllocations: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    totalQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    batchStatus: {
      type: String,
      required: true,
      enum: Object.values(BATCH_STATUS),
      default: BATCH_STATUS.GENERATED
    }
  },
  {
    timestamps: true,
    collection: 'allocationbatches'
  }
);

allocationBatchSchema.index({ createdBy: 1, createdAt: -1 });
allocationBatchSchema.index({ batchStatus: 1 });

export const AllocationBatch = mongoose.model('AllocationBatch', allocationBatchSchema);
