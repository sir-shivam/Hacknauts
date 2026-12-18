import mongoose from 'mongoose';
import { ITEM_TYPES } from '../constants/index.js';

const inventorySchema = new mongoose.Schema(
  {
    centreId: {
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
    totalQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    availableQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    reservedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    inTransitQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    deliveredQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    version: {
      type: Number,
      required: true,
      default: 0
    }
  },
  {
    timestamps: true,
    collection: 'inventories'
  }
);

inventorySchema.index({ centreId: 1, itemType: 1 }, { unique: true });

export const Inventory = mongoose.model('Inventory', inventorySchema);
