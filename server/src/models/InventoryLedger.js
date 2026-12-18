import mongoose from 'mongoose';
import { INVENTORY_LEDGER_EVENTS, ITEM_TYPES } from '../constants/index.js';

const inventoryLedgerSchema = new mongoose.Schema(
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
    eventType: {
      type: String,
      required: true,
      enum: Object.values(INVENTORY_LEDGER_EVENTS)
    },
    deltaTotal: {
      type: Number,
      required: true
    },
    deltaAvailable: {
      type: Number,
      required: true
    },
    deltaReserved: {
      type: Number,
      required: true
    },
    deltaInTransit: {
      type: Number,
      required: true
    },
    deltaDelivered: {
      type: Number,
      required: true
    },
    referenceType: {
      type: String,
      required: true,
      enum: ['DONATION', 'ALLOCATION', 'DELIVERY', 'ADJUSTMENT']
    },
    referenceId: {
      type: String,
      required: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    note: {
      type: String,
      default: ''
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    timestamps: false,
    collection: 'inventoryledgers'
  }
);

inventoryLedgerSchema.index({ centreId: 1, itemType: 1, createdAt: -1 });
inventoryLedgerSchema.index({ referenceType: 1, referenceId: 1 });

export const InventoryLedger = mongoose.model('InventoryLedger', inventoryLedgerSchema);
