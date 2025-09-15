import { Schema, model, Document } from 'mongoose';

export interface IShopifyStore extends Document {
  tenantId: Schema.Types.ObjectId;
  shop: string;
  accessToken: string;
  scopes: string[];
  isActive: boolean;
  lastSyncedAt?: Date;
  webhooksRegistered: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const shopifyStoreSchema = new Schema<IShopifyStore>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    shop: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    accessToken: {
      type: String,
      required: true,
    },
    scopes: [{
      type: String,
    }],
    isActive: {
      type: Boolean,
      default: true,
    },
    lastSyncedAt: {
      type: Date,
    },
    webhooksRegistered: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
shopifyStoreSchema.index({ shop: 1 }, { unique: true });
shopifyStoreSchema.index({ tenantId: 1, isActive: 1 });

export const ShopifyStore = model<IShopifyStore>('ShopifyStore', shopifyStoreSchema);
