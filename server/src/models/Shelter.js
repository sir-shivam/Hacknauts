import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema(
  {
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 }
  },
  { _id: false }
);

const shelterSchema = new mongoose.Schema(
  {
    shelterId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    address: {
      type: String,
      required: true,
      trim: true
    },
    location: {
      type: locationSchema,
      default: undefined
    },
    capacity: {
      type: Number,
      min: 0,
      default: undefined
    },
    currentOccupancy: {
      type: Number,
      min: 0,
      default: undefined,
      validate: {
        validator(val) {
          if (val === undefined || val === null || this.capacity === undefined || this.capacity === null) {
            return true;
          }
          return val <= this.capacity;
        },
        message: 'currentOccupancy cannot exceed capacity.'
      }
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true
    }
  },
  {
    timestamps: true,
    collection: 'shelters'
  }
);

shelterSchema.index({ contactId: 1 });
shelterSchema.index({ isActive: 1 });

export const Shelter = mongoose.model('Shelter', shelterSchema);
