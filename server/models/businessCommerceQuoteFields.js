'use strict';

const { Schema } = require('mongoose');
const ObjectId = Schema.Types.ObjectId;

const substitution = new Schema({
  productName: String, sizeName: String, reason: String,
}, { _id: false });

const businessLineFields = {
  // Set when staff quoted the line under their own name (no catalogue match):
  // productName is the quoted name and this keeps what the customer asked for.
  requestedName: String,
  requestItem: ObjectId, brand: String, packaging: String, unit: String, discountAmount: Number, taxAmount: Number,
  substitution: { type: substitution, default: undefined },
};

const paymentReceipt = new Schema({
  method: String, reference: String, transactionId: String, amount: Number, currency: String, paidAt: Date, channel: String,
}, { _id: false });

const businessQuote = new Schema({
  organization: { type: ObjectId, ref: 'BusinessAccount', required: true, immutable: true },
  request: { type: ObjectId, ref: 'BusinessRequest', required: true, immutable: true },
  registeredName: String,
  version: { type: Number, required: true, min: 1 },
  status: {
    type: String, required: true,
    enum: ['draft', 'sent', 'superseded', 'accepted', 'rejected', 'revision_requested', 'awaiting_payment', 'partially_paid', 'paid'],
  },
  draftRevision: Number,
  validUntil: Date, estimatedDeliveryDate: Date, paymentTerms: String, terms: String,
  discountTotal: Number, taxAmount: Number, packagingFee: Number, depositAmount: Number,
  responseReason: String, respondedBy: { type: ObjectId, ref: 'User' }, respondedAt: Date, ageVerified: Boolean,
  pricingOverrideReason: String,
  sourcing: { type: [Schema.Types.Mixed], default: undefined },
  order: { type: ObjectId, ref: 'Order' },
  chargeGeneration: { type: Number, default: 0 },
  activeCharge: { type: new Schema({
    reference: String, amount: Number, installment: { type: String, enum: ['deposit', 'balance'] },
  }, { _id: false }), default: undefined },
  receipts: { type: [paymentReceipt], default: [] },
}, { _id: false });

module.exports = { businessQuote, businessLineFields, paymentReceipt };
