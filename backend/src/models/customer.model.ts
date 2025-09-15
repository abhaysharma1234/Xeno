import { Schema, model, Document } from 'mongoose';

export interface ICustomer extends Document {
  tenantId: Schema.Types.ObjectId;
  shopifyStoreId: Schema.Types.ObjectId;
  shopifyCustomerId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  totalSpent: number;
  ordersCount: number;
  tags: string[];
  acceptsMarketing: boolean;
  lastOrderId?: string;
  lastOrderDate?: Date;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
  shopifyData: Record<string, any>;
}

const customerSchema = new Schema<ICustomer>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    shopifyStoreId: {
      type: Schema.Types.ObjectId,
      ref: 'ShopifyStore',
      required: true,
      index: true,
    },
    shopifyCustomerId: {
      type: String,
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    firstName: {
      type: String,
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    totalSpent: {
      type: Number,
      default: 0,
    },
    ordersCount: {
      type: Number,
      default: 0,
    },
    tags: [{
      type: String,
      trim: true,
    }],
    acceptsMarketing: {
      type: Boolean,
      default: false,
    },
    lastOrderId: {
      type: String,
    },
    lastOrderDate: {
      type: Date,
    },
    currency: {
      type: String,
      default: 'USD',
    },
    shopifyData: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for tenant and shopifyCustomerId to ensure uniqueness within a tenant
customerSchema.index(
  { tenantId: 1, shopifyCustomerId: 1 },
  { unique: true }
);

// Indexes for common queries
customerSchema.index({ tenantId: 1, email: 1 });
customerSchema.index({ tenantId: 1, totalSpent: -1 });
customerSchema.index({ tenantId: 1, lastOrderDate: -1 });

export const Customer = model<ICustomer>('Customer', customerSchema);
