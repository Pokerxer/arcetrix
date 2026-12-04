'use strict';

const { Schema, model, models } = require('mongoose');

const text = maxlength => ({ type: String, trim: true, maxlength });
const tagList = () => ({ type: [text(100)], validate: values => values.length <= 40 });
const supplierSchema = new Schema({
  name: { ...text(150), required: true },
  nameKey: { type: String, required: true, select: false },
  type: { type: String, enum: ['wholesaler', 'distributor', 'importer', 'manufacturer', 'other'], default: 'wholesaler' },
  email: { ...text(150), lowercase: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  phone: text(40),
  contactName: text(120),
  address: text(400),
  categories: tagList(),
  brands: tagList(),
  coverage: tagList(),
  paymentTerms: text(400),
  minimumOrder: { type: Number, min: 0, max: 1_000_000_000 },
  leadDays: { type: Number, min: 0, max: 365, validate: Number.isInteger },
  status: { type: String, enum: ['pending', 'verified', 'suspended'], default: 'pending' },
  authenticityEvidence: text(1500),
  notes: text(3000),
  verifiedAt: Date,
  verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, optimisticConcurrency: true });

supplierSchema.index({ nameKey: 1 }, { unique: true });
supplierSchema.index({ status: 1, name: 1, _id: 1 });

module.exports = models.BusinessSourcingSupplier || model('BusinessSourcingSupplier', supplierSchema);
