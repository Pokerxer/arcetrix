'use strict';
// One payment link/QR for one reservation revision. Payment always goes to the
// DrinksHarbour platform account. Only provider verification moves `state` to
// verified — there is no mark-paid path.
//
// One live attempt per reservation: `live` is true exactly while state is
// pending|uncertain, and a partial unique index on {reservation} where
// live:true enforces it. The pre('validate') hook keeps `live` in step on
// save(); code using updateOne/findOneAndUpdate MUST set `live` itself
// (true for pending/uncertain, unset otherwise) in the same update.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;
const { kobo, nullableKobo } = require('./PickupSchemaHelpers');

const STATES = ['pending', 'verified', 'failed', 'expired', 'superseded', 'uncertain', 'mismatch'];
const LIVE_STATES = ['pending', 'uncertain'];

const schema = new Schema({
  reservation: { type: ObjectId, ref: 'PickupReservation', required: true },
  tenant: { type: ObjectId, ref: 'Tenant', required: true },
  shopId: { type: String, required: true },
  revision: { type: Number, required: true },
  provider: { type: String, enum: ['paystack', 'stub'], required: true },
  reference: { type: String, required: true, match: /^dhp-[A-Za-z0-9_-]{8,}$/ },
  amountMinor: kobo(true),
  currency: { type: String, enum: ['NGN'], default: 'NGN' },
  state: { type: String, enum: STATES, default: 'pending' },
  live: { type: Boolean, default: undefined },
  checkoutUrl: { type: String, default: null },
  channel: { type: String, enum: ['qr', 'sms', 'whatsapp', null], default: null },
  expiresAt: { type: Date, required: true },
  verifiedAt: { type: Date, default: null },
  providerFeeMinor: nullableKobo(), // null = unknown, never zero by assumption
  providerStatus: { type: String, default: null },
  lastVerifiedAt: { type: Date, default: null }, // payment-status verify throttle (10 s)
  createdBy: { type: ObjectId, ref: 'User', default: null },
}, { timestamps: true, versionKey: false });

schema.pre('validate', function () {
  this.live = LIVE_STATES.includes(this.state) ? true : undefined;
});

schema.index({ reference: 1 }, { unique: true });
schema.index({ reservation: 1 }, { unique: true, partialFilterExpression: { live: true } });
schema.index({ tenant: 1, shopId: 1, state: 1 });

module.exports = mongoose.models.PickupPaymentAttempt || mongoose.model('PickupPaymentAttempt', schema);
module.exports.STATES = STATES;
module.exports.LIVE_STATES = LIVE_STATES;
