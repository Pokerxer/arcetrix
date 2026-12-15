'use strict';
// Append-only reservation transition log (05 §5). No update/delete path, no TTL.
// Never store the raw code token, backup code or code hash here.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;
const { appendOnly } = require('./PickupSchemaHelpers');

const ACTIONS = [
  'create', 'confirm', 'decline', 'scan', 'revise_propose', 'revise_accept', 'revise_reject',
  'link_issue', 'link_supersede', 'payment_verified', 'payment_mismatch', 'handover',
  'collected', 'cancel', 'expire', 'refund', 'lookup_failed', 'code_issue', 'payment_unfulfillable',
];

const schema = new Schema({
  tenant: { type: ObjectId, ref: 'Tenant', required: true },
  shopId: { type: String, required: true },
  warehouse: { type: ObjectId, ref: 'Warehouse', default: null },
  reservation: { type: ObjectId, ref: 'PickupReservation', required: true },
  seq: { type: Number, required: true, min: 1 },
  from: { type: String, default: null },
  to: { type: String, default: null },
  action: { type: String, enum: ACTIONS, required: true },
  actor: {
    kind: { type: String, enum: ['customer', 'pos_user', 'tenant_admin', 'platform_admin', 'finance', 'system', 'gateway'], required: true },
    userId: { type: ObjectId, ref: 'User', default: null },
    role: { type: String, default: null },
    posSession: { type: ObjectId, default: null },
    register: { type: String, default: null },
  },
  reason: { type: String, default: null },
  revision: { type: Number, default: null },
  paymentAttempt: { type: ObjectId, ref: 'PickupPaymentAttempt', default: null },
  paymentReference: { type: String, default: null },
  amounts: {
    customerTotal: { type: Number, default: null },
    vendorPayout: { type: Number, default: null },
    providerFee: { type: Number, default: null },
    platformMargin: { type: Number, default: null },
    currency: { type: String, default: 'NGN' },
  },
  requestId: { type: String, default: null },
  ip: { type: String, default: null },
  at: { type: Date, default: Date.now },
}, { versionKey: false });

schema.index({ reservation: 1, seq: 1 }, { unique: true });
schema.index({ tenant: 1, shopId: 1, at: -1 });
appendOnly(schema, 'PickupReservationEvent');

module.exports = mongoose.models.PickupReservationEvent || mongoose.model('PickupReservationEvent', schema);
module.exports.ACTIONS = ACTIONS;
