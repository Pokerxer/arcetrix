'use strict';

const { Schema, model } = require('mongoose');

const schema = new Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  benefits: [String],
  eligibility: String,
  minimumCompletedSpend: Number,
  reviewPeriodDays: Number,
  expiryDays: Number,
  discountPercentage: Number,
  active: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = model('BusinessAccountTier', schema);
