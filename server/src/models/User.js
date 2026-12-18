import mongoose from 'mongoose';
import { USER_ROLES } from '../constants/index.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      required: true,
      enum: Object.values(USER_ROLES)
    },
    phone: {
      type: String,
      trim: true
    },
    assignedCentreId: {
      type: String,
      trim: true,
      default: null
    },
    assignedShelterId: {
      type: String,
      trim: true,
      default: null
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true
    },
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    collection: 'users'
  }
);

userSchema.index({ role: 1 });
userSchema.index({ assignedCentreId: 1 });
userSchema.index({ assignedShelterId: 1 });

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone || null,
    assignedCentreId: this.assignedCentreId || null,
    assignedShelterId: this.assignedShelterId || null,
    isActive: this.isActive,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

export const User = mongoose.model('User', userSchema);
