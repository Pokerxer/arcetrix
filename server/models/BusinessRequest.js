'use strict';

const { Schema, model } = require('mongoose');

const statuses = [
  'draft', 'submitted', 'under_review', 'sourcing_in_progress',
  'awaiting_supplier_quotations', 'quotation_being_prepared', 'quotation_sent',
  'customer_reviewing', 'revision_requested', 'quotation_rejected', 'quotation_accepted',
  'awaiting_payment', 'partially_paid', 'payment_confirmed', 'procurement_in_progress',
  'ready_for_dispatch', 'out_for_delivery', 'partially_delivered', 'delivered',
  'completed', 'cancelled', 'expired',
];

const reference = (ref) => ({ type: Schema.Types.ObjectId, ref });
// Order lines mirror the Sales editor: 'product' lines are sourced, priced and
// quoted; 'section' and 'note' lines are presentation only (a heading or a
// free-text remark) and never carry a quantity.
const lineTypes = ['product', 'section', 'note'];
const lineSchema = new Schema({
  lineType: { type: String, enum: lineTypes, default: 'product' },
  product: reference('Product'),
  name: { type: String, required: true },
  brand: String,
  size: String,
  packaging: String,
  // Required for product lines by normalizeLine, which every write goes through.
  quantity: { type: Number, min: 1, max: 100000 },
  image: String,
  unit: String,
  specifications: String,
  allowAlternatives: Boolean,
});

const historySchema = new Schema({
  status: { type: String, enum: statuses, required: true },
  actor: reference('User'),
  at: { type: Date, required: true },
  note: String,
}, { _id: false });

const attachmentSchema = new Schema({
  name: String,
  contentType: String,
  size: Number,
  data: { type: Buffer, select: false },
});

const schema = new Schema({
  organization: { ...reference('BusinessAccount'), required: true, immutable: true },
  createdBy: { ...reference('User'), required: true, immutable: true },
  title: String,
  purpose: String,
  deliveryDate: String,
  deliveryAddress: String,
  eventDate: String,
  guests: Number,
  budget: Number,
  notes: String,
  allowPartial: { type: Boolean, default: false },
  substitutionPreference: String,
  packagingRequirements: String,
  isTemplate: { type: Boolean, default: false },
  recurrence: {
    frequency: { type: String, enum: ['weekly', 'fortnightly', 'monthly'] },
    startDate: String,
  },
  items: [lineSchema],
  attachments: [attachmentSchema],
  status: { type: String, enum: statuses, default: 'draft', required: true },
  statusHistory: [historySchema],
  currentQuote: String,
  acceptedQuote: String,
  revision: { type: Number, default: 0 },
}, { timestamps: true });

schema.index({ organization: 1, updatedAt: -1, _id: -1 });
schema.index({ status: 1, updatedAt: -1, _id: -1 });
schema.index({ updatedAt: -1, _id: -1 });

module.exports = model('BusinessRequest', schema);
