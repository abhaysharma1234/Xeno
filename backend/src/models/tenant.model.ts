import { Schema, model, Document } from 'mongoose';

export interface ITenant extends Document {
  name: string;
  domain: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<ITenant>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    domain: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
tenantSchema.index({ domain: 1 }, { unique: true });

export const Tenant = model<ITenant>('Tenant', tenantSchema);
