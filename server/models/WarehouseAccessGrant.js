const { Schema, model } = require('mongoose');
const actions = require('../config/warehouseActions');

const schema = new Schema({
  // The compound identity uses MongoDB's built-in unique index.
  _id: String,
  tenant: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  warehouse: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  subjectType: { type: String, enum: ['user', 'role'], required: true },
  subject: { type: Schema.Types.ObjectId, required: true },
  actions: [{ type: String, enum: Object.keys(actions) }],
  // POS registers (posSettings.shops _id strings, or 'retail') this grant's
  // location:* actions cover. Empty = every register at the location.
  registers: [{ type: String, match: /^(retail|[a-f\d]{24})$/i }],
  members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  memberAssignments: [{
    _id: false,
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    assignment: Schema.Types.ObjectId,
  }],
}, { timestamps: true });

schema.index({ tenant: 1, subjectType: 1, subject: 1 });
module.exports = model('WarehouseAccessGrant', schema);
