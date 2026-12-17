'use strict';
const mongoose = require('mongoose');
const { Schema } = mongoose;

// One row per Instagram DM, in or out. `mid` is Meta's message id: unique, so a
// webhook retry cannot produce a second reply (see services/instagramDm/README.md).
const schema = new Schema({
  mid: { type: String, required: true, maxlength: 300 },
  // The customer's Instagram-scoped id, whichever direction the message went.
  customerId: { type: String, required: true, maxlength: 100 },
  direction: { type: String, enum: ['in', 'out'], required: true },
  // out: 'bot' = sent by this server, 'human' = typed by staff in the Instagram app.
  author: { type: String, enum: ['customer', 'bot', 'human'], required: true },
  text: { type: String, default: '', maxlength: 4000 },
  status: { type: String, enum: ['received', 'replied', 'skipped', 'failed', 'sent'], default: 'received' },
  skipReason: { type: String, maxlength: 60 },
  // A bot message that handed the customer over to staff (pauses the bot 24h).
  handover: { type: Boolean, default: false },
  sentAt: { type: Date, default: Date.now },
}, { timestamps: true });

schema.index({ mid: 1 }, { unique: true });
schema.index({ customerId: 1, sentAt: -1 });

module.exports = mongoose.models.InstagramDmMessage || mongoose.model('InstagramDmMessage', schema);
