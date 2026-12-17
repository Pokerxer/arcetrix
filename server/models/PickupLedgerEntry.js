'use strict';
// Platform-side settlement ledger for pickup (04 §3). Append-only: corrections
// are new *_reversal rows pointing at the original via reversalOf.
// - idempotencyKey unique (e.g. `pickup:<reservationId>:<reference>:dh_commission`)
// - at most ONE dh_commission row per reservation (partial unique index);
//   reversals use kind 'dh_commission_reversal', so they never collide.
// - provider_fee amountMinor is null until the provider reports it (never inferred).
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;
const { appendOnly } = require('./PickupSchemaHelpers');

const BASE_KINDS = ['customer_payment', 'vendor_payout_payable', 'dh_commission', 'provider_fee'];
const KINDS = [...BASE_KINDS, ...BASE_KINDS.map((k) => `${k}_reversal`)];

const schema = new Schema({
  reservation: { type: ObjectId, ref: 'PickupReservation', required: true },
  tenant: { type: ObjectId, ref: 'Tenant', required: true },
  shopId: { type: String, required: true },
  kind: { type: String, enum: KINDS, required: true },
  amountMinor: {
    type: Number,
    default: null,
    validate: {
      validator(v) {
        if (v === null || v === undefined) return this.kind === 'provider_fee' || this.kind === 'provider_fee_reversal';
        return Number.isSafeInteger(v);
      },
      message: 'amountMinor must be whole kobo (null only for an unknown provider fee)',
    },
  },
  currency: { type: String, enum: ['NGN'], default: 'NGN' },
  provider: { type: String, default: null },
  reference: { type: String, default: null },
  paymentAttempt: { type: ObjectId, ref: 'PickupPaymentAttempt', default: null },
  agreementVersion: { type: Number, default: null },
  reversalOf: { type: ObjectId, ref: 'PickupLedgerEntry', default: null },
  idempotencyKey: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

schema.index({ idempotencyKey: 1 }, { unique: true });
schema.index({ reservation: 1 }, { unique: true, partialFilterExpression: { kind: 'dh_commission' }, name: 'one_dh_commission_per_reservation' });
schema.index({ tenant: 1, createdAt: -1 });
schema.index({ reservation: 1, kind: 1 });
appendOnly(schema, 'PickupLedgerEntry');

module.exports = mongoose.models.PickupLedgerEntry || mongoose.model('PickupLedgerEntry', schema);
module.exports.KINDS = KINDS;
