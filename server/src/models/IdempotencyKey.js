import mongoose from 'mongoose';

const idempotencyKeySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    routeFingerprint: {
      type: String,
      required: true
    },
    status: {
      type: String,
      required: true,
      enum: ['PROCESSING', 'COMPLETED'],
      default: 'PROCESSING'
    },
    statusCode: {
      type: Number,
      default: null
    },
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      expires: 86400
    }
  },
  {
    timestamps: false,
    collection: 'idempotencykeys'
  }
);

export const IdempotencyKey = mongoose.model('IdempotencyKey', idempotencyKeySchema);
