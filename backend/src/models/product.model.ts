import { Schema, model, Document } from 'mongoose';

export interface IProductVariant {
  id: string;
  title: string;
  price: string;
  sku: string;
  position: number;
  inventoryQuantity: number;
  weight: number;
  weightUnit: string;
  requiresShipping: boolean;
  taxable: boolean;
  barcode?: string;
  imageId?: string;
}

export interface IProductImage {
  id: string;
  src: string;
  position: number;
  alt?: string;
  width: number;
  height: number;
}

export interface IProduct extends Document {
  tenantId: Schema.Types.ObjectId;
  shopifyStoreId: Schema.Types.ObjectId;
  shopifyProductId: string;
  title: string;
  bodyHtml?: string;
  vendor?: string;
  productType?: string;
  handle: string;
  publishedAt?: Date;
  templateSuffix?: string;
  publishedScope: string;
  tags: string[];
  status: 'active' | 'archived' | 'draft';
  variants: IProductVariant[];
  images: IProductImage[];
  options: Array<{
    id: string;
    name: string;
    position: number;
    values: string[];
  }>;
  createdAt: Date;
  updatedAt: Date;
  shopifyData: Record<string, any>;
}

const productVariantSchema = new Schema<IProductVariant>({
  id: { type: String, required: true },
  title: { type: String, required: true },
  price: { type: String, required: true },
  sku: { type: String, default: '' },
  position: { type: Number, required: true },
  inventoryQuantity: { type: Number, default: 0 },
  weight: { type: Number, default: 0 },
  weightUnit: { type: String, default: 'g' },
  requiresShipping: { type: Boolean, default: true },
  taxable: { type: Boolean, default: true },
  barcode: { type: String },
  imageId: { type: String },
}, { _id: false });

const productImageSchema = new Schema<IProductImage>({
  id: { type: String, required: true },
  src: { type: String, required: true },
  position: { type: Number, required: true },
  alt: { type: String },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
}, { _id: false });

const productOptionSchema = new Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  position: { type: Number, required: true },
  values: [{ type: String }],
}, { _id: false });

const productSchema = new Schema<IProduct>(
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
    shopifyProductId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    bodyHtml: {
      type: String,
    },
    vendor: {
      type: String,
      trim: true,
    },
    productType: {
      type: String,
      trim: true,
    },
    handle: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    publishedAt: {
      type: Date,
    },
    templateSuffix: {
      type: String,
    },
    publishedScope: {
      type: String,
      default: 'web',
    },
    tags: [{
      type: String,
      trim: true,
    }],
    status: {
      type: String,
      enum: ['active', 'archived', 'draft'],
      default: 'active',
    },
    variants: [productVariantSchema],
    images: [productImageSchema],
    options: [productOptionSchema],
    shopifyData: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for tenant and shopifyProductId to ensure uniqueness within a tenant
productSchema.index(
  { tenantId: 1, shopifyProductId: 1 },
  { unique: true }
);

// Indexes for common queries
productSchema.index({ tenantId: 1, status: 1 });
productSchema.index({ tenantId: 1, productType: 1 });
productSchema.index({ tenantId: 1, vendor: 1 });
productSchema.index({ tenantId: 1, tags: 1 });
productSchema.index({ 'variants.sku': 1 });

export const Product = model<IProduct>('Product', productSchema);
