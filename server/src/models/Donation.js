import mongoose from 'mongoose';
import { DONATION_CONDITIONS, ITEM_TYPES } from '../constants/index.js';

const donationSchema = new mongoose.Schema(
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
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'quantity must be an integer.'
      }
    },
    donorName: {
      type: String,
      trim: true,
      default: 'Anonymous'
    },
    condition: {
      type: String,
      enum: Object.values(DONATION_CONDITIONS),
      default: DONATION_CONDITIONS.GOOD
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    receivedAt: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    timestamps: true,
    collection: 'donations'
  }
);

donationSchema.index({ centreId: 1, receivedAt: -1 });
donationSchema.index({ itemType: 1 });
donationSchema.index({ createdBy: 1 });

export const Donation = mongoose.model('Donation', donationSchema);
