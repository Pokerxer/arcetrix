'use strict';
// Verified provider payments that cannot be THE settlement of a live
// awaiting-payment reservation (duplicate, late, mismatch, unknown reference).
// Creates no sale, no stock movement and no commission. Unique per
// provider + reference.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;
const { nullableKobo } = require('./PickupSchemaHelpers');

const KINDS = ['duplicate', 'late', 'mismatch', 'unknown_reference', 'unfulfillable', 'feature_off'];
const STATES = ['open', 'refund_required', 'refund_pending', 'refunded', 'applied_by_admin', 'closed'];

const schema = new Schema({
  provider: { type: String, required: true },
  reference: { type: String, required: true },
  kind: { type: String, enum: KINDS, required: true },
  state: { type: String, enum: STATES, default: 'open' },
  amountMinor: nullableKobo(),
  currency: { type: String, default: null },
  reservation: { type: ObjectId, ref: 'PickupReservation', default: null },
  paymentAttempt: { type: ObjectId, ref: 'PickupPaymentAttempt', default: null },
  tenant: { type: ObjectId, ref: 'Tenant', default: null },
  shopId: { type: String, default: null },
  detail: { type: String, default: '' },
  history: [{
    _id: false,
    from: String, to: String, at: { type: Date, default: Date.now },
    by: { type: ObjectId, ref: 'User', default: null }, reason: String,
  }],
}, { timestamps: true, versionKey: false });

schema.index({ provider: 1, reference: 1 }, { unique: true });
schema.index({ state: 1, createdAt: 1 });
schema.index({ tenant: 1, createdAt: -1 });

module.exports = mongoose.models.PickupSuspense || mongoose.model('PickupSuspense', schema);
module.exports.KINDS = KINDS;
module.exports.STATES = STATES;
