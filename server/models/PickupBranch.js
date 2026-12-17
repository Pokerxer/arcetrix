'use strict';
// A pickup branch = an active named POS shop (tenant.posSettings.shops[]) with a
// bound warehouse (D1). shopId is the shop subdoc _id as a string. The built-in
// 'retail' register is not a pickup branch in v1. Default disabled.
const mongoose = require('mongoose');
const { Schema } = mongoose;
const { ObjectId } = Schema;

const hourSchema = new Schema({
  day: { type: Number, min: 0, max: 6, required: true }, // 0 = Sunday
  open: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
  close: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
}, { _id: false });

const schema = new Schema({
  tenant: { type: ObjectId, ref: 'Tenant', required: true },
  shopId: { type: String, required: true, match: /^[a-f\d]{24}$/i },
  warehouse: { type: ObjectId, ref: 'Warehouse', default: null }, // snapshot at last write
  enabled: { type: Boolean, default: false },
  enabledAt: { type: Date, default: null },
  enabledBy: { type: ObjectId, ref: 'User', default: null },
  disabledAt: { type: Date, default: null },
  disabledBy: { type: ObjectId, ref: 'User', default: null },
  address: {
    line1: { type: String, trim: true, default: '' },
    line2: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    landmark: { type: String, trim: true, default: '' },
  },
  addressVerifiedAt: { type: Date, default: null },
  addressVerifiedBy: { type: ObjectId, ref: 'User', default: null },
  hours: { type: [hourSchema], default: [] },
  instructions: { type: String, trim: true, maxlength: 1000, default: '' },
  windowMinutes: { type: Number, min: 30, max: 1440, default: 120 },
}, { timestamps: true, versionKey: false });

schema.index({ tenant: 1, shopId: 1 }, { unique: true });

module.exports = mongoose.models.PickupBranch || mongoose.model('PickupBranch', schema);
