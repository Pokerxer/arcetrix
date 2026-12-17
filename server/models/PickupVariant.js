'use strict';
// Approval + pricing agreement + manual shelf record for one exact
// branch × SubProduct × Size × pack. Approval never spreads to other
// branches, sizes or packs. variantKey = `${subProductId}:${sizeId}:${packQty}`.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;
const { kobo, nullableKobo } = require('./PickupSchemaHelpers');

const MODELS = ['commission_pct', 'commission_fixed', 'trade_markup'];
const SHELF_SOURCES = ['pos_record', 'field_check', 'vendor_list'];

const agreementFields = {
  model: { type: String, enum: [...MODELS, null], default: null },
  ratePct: { type: Number, default: null }, // commission % or trade markup %
  fixedMinor: nullableKobo(), // commission_fixed: kobo per unit
  tradeMinor: nullableKobo(), // trade_markup: vendor payout per unit
  markupMinor: nullableKobo(), // trade_markup: absolute markup per unit (alt to ratePct)
  version: { type: Number, default: 0 },
  vendorAcceptedAt: { type: Date, default: null },
  approvedBy: { type: ObjectId, ref: 'User', default: null },
  updatedAt: { type: Date, default: null },
};

const schema = new Schema({
  tenant: { type: ObjectId, ref: 'Tenant', required: true },
  shopId: { type: String, required: true, match: /^[a-f\d]{24}$/i },
  subProduct: { type: ObjectId, ref: 'SubProduct', required: true },
  size: { type: ObjectId, ref: 'Size', required: true },
  packQty: { type: Number, required: true, min: 1, max: 100,
    validate: { validator: Number.isSafeInteger, message: 'packQty must be whole' } },
  approval: { type: String, enum: ['not_approved', 'approved', 'paused'], default: 'not_approved' },
  approvalChangedAt: { type: Date, default: null },
  approvalChangedBy: { type: ObjectId, ref: 'User', default: null },
  agreement: agreementFields,
  // Previous agreement snapshots (immutable history; reservations snapshot the version).
  agreementHistory: { type: [new Schema(agreementFields, { _id: false })], default: [] },
  shelf: {
    priceMinor: nullableKobo(),
    source: { type: String, enum: [...SHELF_SOURCES, null], default: null },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: ObjectId, ref: 'User', default: null },
    promoMinor: nullableKobo(),
    promoEndsAt: { type: Date, default: null },
  },
}, { timestamps: true, versionKey: false });

schema.index({ tenant: 1, shopId: 1, subProduct: 1, size: 1, packQty: 1 }, { unique: true });
schema.index({ tenant: 1, shopId: 1, approval: 1 });

module.exports = mongoose.models.PickupVariant || mongoose.model('PickupVariant', schema);
module.exports.MODELS = MODELS;
module.exports.SHELF_SOURCES = SHELF_SOURCES;
module.exports.kobo = kobo;
