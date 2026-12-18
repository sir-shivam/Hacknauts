import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      required: true,
      trim: true
    },
    entityType: {
      type: String,
      required: true,
      enum: ['INVENTORY', 'REQUIREMENT', 'ALLOCATION', 'DELIVERY', 'DONATION', 'USER', 'CENTRE', 'SHELTER']
    },
    entityId: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      default: null
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined
    },
    requestId: {
      type: String,
      default: null
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    timestamps: false,
    collection: 'auditlogs'
  }
);

auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });
auditLogSchema.index({ actorId: 1 });
auditLogSchema.index({ eventType: 1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
