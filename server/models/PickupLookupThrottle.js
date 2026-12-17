'use strict';
// Shared-store failed-lookup counters for POS code lookup (05 §2). In-memory
// limiting is not safe on serverless, so counts live in Mongo with a TTL.
// _id = `user:<userId>` | `register:<tenant>:<shopId>` | `tenant:<tenant>`.
const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  _id: String,
  count: { type: Number, default: 0 },
  windowStart: { type: Date, default: Date.now },
  lockedUntil: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
module.exports = mongoose.models.PickupLookupThrottle || mongoose.model('PickupLookupThrottle', schema);
