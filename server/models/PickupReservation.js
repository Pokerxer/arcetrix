'use strict';
// A customer's pickup reservation at one branch of one vendor. Defined in
// backend part 1; the lifecycle (create/confirm/pay/handover) lands in part 2.
// Prices are snapshots of the server-confirmed revision, never recomputed.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;
const { kobo, nullableKobo } = require('./PickupSchemaHelpers');

const STATES = [
  'reserved_unconfirmed', 'confirmed_held', 'awaiting_payment', 'paid',
  'paid_uncollected', 'handed_over', 'collected', 'declined', 'cancelled',
  'expired_unpaid', 'refund_pending', 'refunded',
];
const UNPAID_OPEN = ['reserved_unconfirmed', 'confirmed_held'];
const AWAITING_PAYMENT = ['awaiting_payment'];
const PAID_OPEN = ['paid', 'paid_uncollected', 'handed_over'];

const lineSchema = new Schema({
  lineId: { type: String, required: true },
  subProduct: { type: ObjectId, ref: 'SubProduct', required: true },
  size: { type: ObjectId, ref: 'Size', required: true },
  packQty: { type: Number, default: 1, min: 1 },
  name: { type: String, default: '' },
  sizeLabel: { type: String, default: '' },
  packLabel: { type: String, default: '' },
  quantity: { type: Number, required: true, min: 1 },
  unitPriceMinor: kobo(true),
  lineTotalMinor: kobo(true),
  vendorPayoutMinor: kobo(true),
  commissionMinor: { type: Number, required: true }, // L = V + C exactly
  agreementModel: { type: String, default: null },
  agreementVersion: { type: Number, default: null },
  shelfPriceMinor: nullableKobo(),
}, { _id: false });

const revisionSchema = new Schema({
  revision: { type: Number, required: true },
  items: { type: [lineSchema], default: [] },
  totalMinor: kobo(true),
  previousTotalMinor: kobo(true),
  createdAt: { type: Date, default: Date.now },
  createdBy: { type: ObjectId, ref: 'User', default: null },
  reason: { type: String, enum: ['quantity_reduced', 'price_lowered', null], default: null }, // C3-08
}, { _id: false });

const schema = new Schema({
  number: { type: String, required: true, match: /^DH-PU-\d{5,}$/ },
  tenant: { type: ObjectId, ref: 'Tenant', required: true },
  shopId: { type: String, required: true },
  warehouse: { type: ObjectId, ref: 'Warehouse', required: true },
  customer: { type: ObjectId, ref: 'User', required: true },
  customerFirstName: { type: String, default: '' }, // D10: the only customer detail shown at the till
  state: { type: String, enum: STATES, default: 'reserved_unconfirmed' },
  revision: { type: Number, default: 1 },
  items: { type: [lineSchema], default: [] },
  totalMinor: kobo(true),
  currency: { type: String, enum: ['NGN'], default: 'NGN' },
  pickupWindow: { start: { type: Date, default: null }, end: { type: Date, default: null } },
  confirmDeadline: { type: Date, default: null },
  holdExpiresAt: { type: Date, default: null },
  codeHash: { type: String, default: undefined },
  backupHash: { type: String, default: undefined },
  activeAttempt: { type: ObjectId, ref: 'PickupPaymentAttempt', default: null },
  pendingRevision: { type: revisionSchema, default: null },
  saleRef: { type: ObjectId, ref: 'Order', default: null },
  // Stock hold (D8): placed on confirm, consumed once inside settlement.
  holdState: { type: String, enum: ['none', 'held', 'released', 'consumed'], default: 'none' },
  declineNote: { type: String, default: null },
  eventSeq: { type: Number, default: 0 }, // last PickupReservationEvent.seq (CAS counter)
  declineReason: { type: String, default: null },
  cancelReason: { type: String, default: null },
  confirmedAt: Date, awaitingPaymentAt: Date, paidAt: Date, handedOverAt: Date,
  collectedAt: Date, declinedAt: Date, cancelledAt: Date, expiredAt: Date,
  refundRequestedAt: Date, refundedAt: Date,
}, { timestamps: true, versionKey: false });

schema.index({ number: 1 }, { unique: true });
schema.index({ tenant: 1, shopId: 1, state: 1, createdAt: -1 });
schema.index({ customer: 1, createdAt: -1 });
schema.index({ state: 1, confirmDeadline: 1 });
schema.index({ state: 1, holdExpiresAt: 1 });
schema.index({ codeHash: 1 }, { unique: true, partialFilterExpression: { codeHash: { $type: 'string' } } });
schema.index({ tenant: 1, shopId: 1, backupHash: 1 }, { partialFilterExpression: { backupHash: { $type: 'string' } } });

module.exports = mongoose.models.PickupReservation || mongoose.model('PickupReservation', schema);
module.exports.STATES = STATES;
module.exports.UNPAID_OPEN = UNPAID_OPEN;
module.exports.AWAITING_PAYMENT = AWAITING_PAYMENT;
module.exports.PAID_OPEN = PAID_OPEN;
