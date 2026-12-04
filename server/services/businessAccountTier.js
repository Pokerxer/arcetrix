'use strict';

const Tier = require('../models/BusinessAccountTier');
const AuditLog = require('../models/AuditLog');
const { cleanString, cleanArray, cleanNumber } = require('./businessAccountPolicy');
const { ValidationError } = require('../utils/errors');

const DEFAULT_TIERS = [
  { code: 'business', name: 'Business', benefits: ['Bulk quotations', 'Custom product sourcing', 'Recurring supply requests'] },
  { code: 'vip_business', name: 'VIP Business', benefits: ['Preferred negotiated pricing', 'Priority sourcing', 'Account manager where assigned'] },
  { code: 'enterprise', name: 'Enterprise', benefits: ['Custom supply agreements', 'Contract pricing', 'Custom delivery schedules'] },
];

async function listTiers({ admin = false } = {}) {
  const configured = await Tier.find().lean();
  const tiers = new Map(DEFAULT_TIERS.map(tier => [tier.code, { ...tier, active: true }]));
  for (const tier of configured) tiers.set(tier.code, tier);
  if (admin) return [...tiers.values()];
  return [...tiers.values()].filter(tier => tier.active).map(({ code, name, benefits, eligibility }) => ({ code, name, benefits, eligibility, active: true }));
}

async function findTier(code) {
  const tiers = await listTiers({ admin: true });
  return tiers.find(tier => tier.code === code && tier.active);
}

async function updateTier(code, body, actor) {
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(code)) throw new ValidationError('Invalid membership tier code');
  const name = cleanString(body.name, 100, 'Name');
  if (!name) throw new ValidationError('Membership tier name is required');
  if (body.active !== undefined && typeof body.active !== 'boolean') throw new ValidationError('Active must be a boolean');
  if (code === 'business' && body.active === false) throw new ValidationError('The base Business tier must remain active');
  const data = {
    name,
    benefits: cleanArray(body.benefits ?? [], 200, 'Benefits', 20),
    eligibility: cleanString(body.eligibility ?? '', 1000, 'Eligibility'),
    active: body.active ?? true,
  };
  for (const [field, max] of Object.entries({
    minimumCompletedSpend: 1000000000000, reviewPeriodDays: 3650, expiryDays: 3650, discountPercentage: 100,
  })) {
    data[field] = body[field] == null ? null : cleanNumber(body[field], max, field, field.endsWith('Days'));
  }
  const tier = await Tier.findOneAndUpdate(
    { code }, { $set: data }, { upsert: true, new: true, runValidators: true },
  ).lean();
  await AuditLog.create({
    actorUserId: actor._id, actorRole: actor.role, action: 'BUSINESS_MEMBERSHIP_POLICY_UPDATED',
    actionCategory: 'update', targetType: 'BusinessAccountTier', targetId: tier._id,
    changes: { after: { code, ...data } },
  }).catch(() => console.error('Business membership policy audit log write failed', code));
  return tier;
}

module.exports = { listTiers, findTier, updateTier };
