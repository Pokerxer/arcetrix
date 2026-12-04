'use strict';

const mongoose = require('mongoose');
const { Schema } = mongoose;
const { businessQuote, businessLineFields } = require('./businessCommerceQuoteFields');

const lineSchema = new Schema({
  lineType: String,
  productName: String,
  sizeName: String,
  tenantName: String,
  description: String,
  quantity: Number,
  unitPrice: Number,
  subProductId: String,
  productId: String,
  sizeId: String,
  tenantId: String,
  ...businessLineFields,
}, { _id: false });

const schema = new Schema({
  _id: String,
  business: { type: businessQuote, default: undefined },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  customerAccount: { type: Schema.Types.ObjectId, ref: 'User', immutable: true, index: true },
  customer: {
    fullName: String,
    email: String,
    phone: String,
    addressLine1: String,
    city: String,
    state: String,
    country: String,
  },
  lines: [lineSchema],
  shippingFee: { type: Number, default: null },
  delivery: {
    zipCode: String,
    pin: { lat: Number, lon: Number },
  },
  subtotal: Number,
  total: Number,
  revision: { type: Number, default: 0 },
  paymentLocked: Boolean,
  createdAt: { type: Date, required: true },
});
schema.index({ createdAt: -1, _id: -1 });
schema.index({ 'business.request': 1, 'business.version': -1 }, {
  unique: true, partialFilterExpression: { 'business.request': { $type: 'objectId' } },
});
schema.index({ 'business.organization': 1, createdAt: -1 }, {
  partialFilterExpression: { 'business.organization': { $type: 'objectId' } },
});
schema.index({ 'business.order': 1 }, {
  partialFilterExpression: { 'business.order': { $type: 'objectId' } },
});

module.exports = mongoose.model('WhatsAppQuotation', schema);
