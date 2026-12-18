import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema(
  {
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 }
  },
  { _id: false }
);

const collectionCentreSchema = new mongoose.Schema(
  {
    centreId: {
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
    managerId: {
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
    collection: 'collectioncentres'
  }
);

collectionCentreSchema.index({ managerId: 1 });
collectionCentreSchema.index({ isActive: 1 });

export const CollectionCentre = mongoose.model('CollectionCentre', collectionCentreSchema);
