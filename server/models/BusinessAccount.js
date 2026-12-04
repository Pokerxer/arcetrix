'use strict';

const { Schema, model } = require('mongoose');
const { PROFILE_STRINGS, ROLES, STATUSES } = require('../services/businessAccountPolicy');

const reference = modelName => ({ type: Schema.Types.ObjectId, ref: modelName });
const embeddedOptions = { _id: false };
const memberSchema = new Schema({
  user: { ...reference('User'), required: true },
  role: { type: String, enum: ROLES, required: true },
  joinedAt: { type: Date, default: Date.now },
}, embeddedOptions);
const inviteSchema = new Schema({
  email: { type: String, required: true },
  role: { type: String, enum: ROLES.filter(role => role !== 'owner'), required: true },
  invitedBy: reference('User'),
  tokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
});
const documentSchema = new Schema({
  name: String,
  contentType: String,
  size: Number,
  data: { type: Buffer, required: true, select: false },
});
const eventSchema = new Schema({
  actor: reference('User'),
  status: { type: String, enum: STATUSES },
  tier: String,
  previousTier: String,
  at: { type: Date, default: Date.now },
  note: String,
}, embeddedOptions);

const schema = new Schema({
  ...Object.fromEntries(Object.entries(PROFILE_STRINGS).map(([field, maxlength]) => [field, { type: String, maxlength }])),
  deliveryLocations: [String],
  beverageCategories: [String],
  branchCount: Number,
  monthlySpend: Number,
  status: { type: String, enum: STATUSES, default: 'draft', required: true },
  tier: { type: String, default: 'business', required: true },
  membershipExpiresAt: Date,
  accountManagerId: reference('User'),
  reviewNote: String,
  members: { type: [memberSchema], required: true },
  invitations: [inviteSchema],
  documents: [documentSchema],
  history: [eventSchema],
}, { timestamps: true });

schema.index({ 'members.user': 1, updatedAt: -1 });
schema.index({ status: 1, updatedAt: -1 });

module.exports = model('BusinessAccount', schema);
