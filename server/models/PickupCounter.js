'use strict';
// Monotonic counters for pickup numbering (DH-PU-#####). _id = counter name.
const mongoose = require('mongoose');
const schema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
module.exports = mongoose.models.PickupCounter || mongoose.model('PickupCounter', schema);
