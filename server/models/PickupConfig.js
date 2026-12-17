'use strict';
// Platform-wide pickup settings (singleton, _id 'global'). Edited only by
// platform admins via PUT /api/admin/pickup/config (audited). Reading never
// writes: services/pickup/config.js merges DEFAULTS over a missing document.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { kobo } = require('./PickupSchemaHelpers');

const DEFAULTS = Object.freeze({
  minMarginMinor: 100000, // D4: ₦1,000 per unit, after the estimated fee
  feeEstimateBps: 150, // D5: 1.5% …
  feeEstimateCapMinor: 200000, // … capped at ₦2,000 (estimate only)
  confirmDeadlineMinutes: 120, // D7
  graceMinutes: 120,
  paymentLinkTtlMinutes: 15,
  shelfFreshDays: 7,
});

const int = (def, min, max) => ({ type: Number, default: def, min, max,
  validate: { validator: Number.isSafeInteger, message: 'Must be a whole number' } });

const schema = new Schema({
  _id: { type: String, default: 'global' },
  minMarginMinor: { ...kobo(), default: DEFAULTS.minMarginMinor },
  feeEstimateBps: int(DEFAULTS.feeEstimateBps, 0, 10000),
  feeEstimateCapMinor: { ...kobo(), default: DEFAULTS.feeEstimateCapMinor },
  confirmDeadlineMinutes: int(DEFAULTS.confirmDeadlineMinutes, 5, 10080),
  graceMinutes: int(DEFAULTS.graceMinutes, 0, 10080),
  paymentLinkTtlMinutes: int(DEFAULTS.paymentLinkTtlMinutes, 1, 1440),
  shelfFreshDays: int(DEFAULTS.shelfFreshDays, 1, 90),
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  expiryLastRunAt: { type: Date, default: null }, // written by services/pickup/expiry.js
}, { timestamps: true, versionKey: false });

const PickupConfig = mongoose.models.PickupConfig || mongoose.model('PickupConfig', schema);
module.exports = PickupConfig;
module.exports.DEFAULTS = DEFAULTS;
