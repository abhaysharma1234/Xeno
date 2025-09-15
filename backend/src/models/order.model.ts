import { Schema, model, Document, Types } from 'mongoose';

export interface IOrderLineItem {
  id: string;
  productId: string;
  variantId: string;
  title: string;
  quantity: number;
  price: string;
  sku: string;
  variantTitle?: string;
  vendor?: string;
  fulfillmentStatus?: string;
  requiresShipping: boolean;
  taxable: boolean;
  giftCard: boolean;
  taxLines: Array<{
    price: string;
    rate: number;
    title: string;
  }>;
  discountAllocations: Array<{
    amount: string;
    discountApplicationIndex: number;
  }>;
}

export interface IOrderShippingLine {
  code?: string;
  price: string;
  source: string;
  title: string;
  taxLines: Array<{
    price: string;
    rate: number;
    title: string;
  }>;
}

export interface IOrderDiscountCode {
  code: string;
  amount: string;
  type: string;
}

export interface IOrder extends Document {
  tenantId: Types.ObjectId;
  shopifyStoreId: Types.ObjectId;
  shopifyOrderId: string;
  orderNumber: number;
  orderName: string;
  customerId: Types.ObjectId;
  contactEmail?: string;
  currency: string;
  currentSubtotalPrice: string;
  currentTotalDiscounts: string;
  currentTotalPrice: string;
  currentTotalTax: string;
  totalPrice: string;
  subtotalPrice?: string;
  totalTax: string;
  totalDiscounts: string;
  totalShippingPrice: string;
  totalTipReceived: string;
  totalWeight: number;
  shippingAddress?: {
    address1?: string;
    address2?: string;
    city?: string;
    company?: string;
    country?: string;
    countryCode?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    province?: string;
    zip?: string;
    name?: string;
    latitude?: number;
    longitude?: number;
  };
  billingAddress?: {
    address1?: string;
    address2?: string;
    city?: string;
    company?: string;
    country?: string;
    countryCode?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    province?: string;
    zip?: string;
    name?: string;
  };
  lineItems: IOrderLineItem[];
  shippingLines: IOrderShippingLine[];
  discountCodes: IOrderDiscountCode[];
  paymentGatewayNames: string[];
  processedAt: Date;
  cancelledAt?: Date;
  cancelReason?: string;
  closedAt?: Date;
  financialStatus: 'authorized' | 'paid' | 'partially_paid' | 'partially_refunded' | 'pending' | 'refunded' | 'voided';
  fulfillmentStatus: 'fulfilled' | 'partial' | 'restocked' | null;
  tags: string[];
  sourceName?: string;
  referringSite?: string;
  orderStatusUrl?: string;
  note?: string;
  test: boolean;
  confirmed: boolean;
  totalRefunded: string;
  orderCreatedAt: Date;
  orderUpdatedAt: Date;
  processedInMinutes: number;
  shopifyData: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const orderLineItemSchema = new Schema<IOrderLineItem>({
  id: { type: String, required: true },
  productId: { type: String, required: true },
  variantId: { type: String, required: true },
  title: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  price: { type: String, required: true },
  sku: { type: String, required: true },
  variantTitle: { type: String },
  vendor: { type: String },
  fulfillmentStatus: { type: String },
  requiresShipping: { type: Boolean, default: true },
  taxable: { type: Boolean, default: true },
  giftCard: { type: Boolean, default: false },
  taxLines: [{
    price: { type: String, required: true },
    rate: { type: Number, required: true },
    title: { type: String, required: true },
  }],
  discountAllocations: [{
    amount: { type: String, required: true },
    discountApplicationIndex: { type: Number, required: true },
  }],
}, { _id: false });

const orderShippingLineSchema = new Schema<IOrderShippingLine>({
  code: { type: String },
  price: { type: String, required: true },
  source: { type: String, required: true },
  title: { type: String, required: true },
  taxLines: [{
    price: { type: String, required: true },
    rate: { type: Number, required: true },
    title: { type: String, required: true },
  }],
}, { _id: false });

const orderDiscountCodeSchema = new Schema<IOrderDiscountCode>({
  code: { type: String, required: true },
  amount: { type: String, required: true },
  type: { type: String, required: true },
}, { _id: false });

const orderSchema = new Schema<IOrder>(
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
    shopifyOrderId: {
      type: String,
      required: true,
      index: true,
    },
    orderNumber: {
      type: Number,
      required: true,
      index: true,
    },
    orderName: {
      type: String,
      required: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      index: true,
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },
    currency: {
      type: String,
      required: true,
      default: 'USD',
      uppercase: true,
    },
    currentSubtotalPrice: {
      type: String,
      required: true,
    },
    currentTotalDiscounts: {
      type: String,
      required: true,
    },
    currentTotalPrice: {
      type: String,
      required: true,
    },
    currentTotalTax: {
      type: String,
      required: true,
    },
    totalPrice: {
      type: String,
      required: true,
    },
    subtotalPrice: {
      type: String,
    },
    totalTax: {
      type: String,
      required: true,
    },
    totalDiscounts: {
      type: String,
      required: true,
    },
    totalShippingPrice: {
      type: String,
      required: true,
    },
    totalTipReceived: {
      type: String,
      default: '0.00',
    },
    totalWeight: {
      type: Number,
      default: 0,
    },
    shippingAddress: {
      address1: { type: String },
      address2: { type: String },
      city: { type: String },
      company: { type: String },
      country: { type: String },
      countryCode: { type: String },
      firstName: { type: String },
      lastName: { type: String },
      phone: { type: String },
      province: { type: String },
      zip: { type: String },
      name: { type: String },
      latitude: { type: Number },
      longitude: { type: Number },
    },
    billingAddress: {
      address1: { type: String },
      address2: { type: String },
      city: { type: String },
      company: { type: String },
      country: { type: String },
      countryCode: { type: String },
      firstName: { type: String },
      lastName: { type: String },
      phone: { type: String },
      province: { type: String },
      zip: { type: String },
      name: { type: String },
    },
    lineItems: [orderLineItemSchema],
    shippingLines: [orderShippingLineSchema],
    discountCodes: [orderDiscountCodeSchema],
    paymentGatewayNames: [{
      type: String,
    }],
    processedAt: {
      type: Date,
      required: true,
      index: true,
    },
    cancelledAt: {
      type: Date,
    },
    cancelReason: {
      type: String,
    },
    closedAt: {
      type: Date,
    },
    financialStatus: {
      type: String,
      enum: ['authorized', 'paid', 'partially_paid', 'partially_refunded', 'pending', 'refunded', 'voided'],
      required: true,
      index: true,
    },
    fulfillmentStatus: {
      type: String,
      enum: ['fulfilled', 'partial', 'restocked', null],
      index: true,
    },
    tags: [{
      type: String,
      trim: true,
    }],
    sourceName: {
      type: String,
    },
    referringSite: {
      type: String,
    },
    orderStatusUrl: {
      type: String,
    },
    note: {
      type: String,
    },
    test: {
      type: Boolean,
      default: false,
    },
    confirmed: {
      type: Boolean,
      default: false,
    },
    totalRefunded: {
      type: String,
      default: '0.00',
    },
    orderCreatedAt: {
      type: Date,
      required: true,
      index: true,
    },
    orderUpdatedAt: {
      type: Date,
      required: true,
    },
    processedInMinutes: {
      type: Number,
      default: 0,
    },
    shopifyData: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for tenant and shopifyOrderId to ensure uniqueness within a tenant
orderSchema.index(
  { tenantId: 1, shopifyOrderId: 1 },
  { unique: true }
);

// Indexes for common queries
orderSchema.index({ tenantId: 1, financialStatus: 1 });
orderSchema.index({ tenantId: 1, fulfillmentStatus: 1 });
orderSchema.index({ tenantId: 1, 'customerId': 1 });
orderSchema.index({ tenantId: 1, 'processedAt': -1 });
orderSchema.index({ tenantId: 1, 'currentTotalPrice': -1 });
orderSchema.index({ tenantId: 1, 'tags': 1 });

export const Order = model<IOrder>('Order', orderSchema);
