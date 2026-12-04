'use strict';

const { isValidObjectId } = require('mongoose');
const Account = require('../models/BusinessAccount');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { sendEmail } = require('./email.service');
const { findTier } = require('./businessAccountTier');
const {
  STATUSES, EDITABLE_STATUSES, REVIEW_TRANSITIONS, profileInput, validateSubmission, cleanString,
} = require('./businessAccountPolicy');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');

function memberFilter(req, roles = [req.businessRole]) {
  return { _id: req.businessOrganization._id, members: { $elemMatch: { user: req.user._id, role: { $in: roles } } } };
}

function revisionFilter(account) {
  return { _id: account._id, status: account.status, __v: account.__v };
}

async function updateAccount(filter, update) {
  const account = await Account.findOneAndUpdate(filter, { ...update, $inc: { __v: 1 } }, { new: true, runValidators: true }).lean();
  if (!account) throw new ConflictError('The business account changed. Reload and try again.');
  return account;
}

async function createAccount(user, body) {
  const profile = profileInput(body);
  if (!profile.registeredName) throw new ValidationError('Registered business name is required');
  profile.email ??= user.email;
  profile.contactName ??= [user.firstName, user.lastName].filter(Boolean).join(' ');
  return (await Account.create({
    ...profile,
    members: [{ user: user._id, role: 'owner' }],
    history: [{ actor: user._id, status: 'draft' }],
  })).toObject();
}

async function saveProfile(req) {
  const fields = profileInput(req.body);
  const filter = { ...memberFilter(req), status: { $in: EDITABLE_STATUSES } };
  return updateAccount(filter, { $set: fields });
}

async function notifyStatus(account, recipients) {
  const message = `Your DrinksHarbour Business application status is now ${account.status.replace(/_/g, ' ')}. Sign in to your business dashboard for details.`;
  const inApp = Notification.insertMany(recipients.map(recipient => ({
    type: 'general',
    title: 'Business application update',
    message,
    recipient,
    actionUrl: '/business/dashboard',
    actionLabel: 'Open business dashboard',
    metadata: { businessOrganization: String(account._id) },
  })));
  const email = account.email && sendEmail({ to: account.email, subject: 'DrinksHarbour Business application update', text: message });
  const results = await Promise.allSettled([inApp, email]);
  if (results.some(result => result.status === 'rejected' || result.value?.success === false)) {
    console.error('Business application notification could not be delivered', String(account._id));
  }
}

async function submitAccount(req) {
  const account = req.businessOrganization;
  if (!EDITABLE_STATUSES.includes(account.status)) throw new ConflictError('This application has already been submitted');
  validateSubmission(account);
  const status = 'pending_verification';
  const updated = await updateAccount({ ...memberFilter(req), ...revisionFilter(account) }, {
    $set: { status },
    $unset: { reviewNote: 1 },
    $push: { history: { status, actor: req.user._id } },
  });
  await notifyStatus(updated, updated.members.filter(member => ['owner', 'admin'].includes(member.role)).map(member => member.user));
  return updated;
}

const reviewSorts = new Map([
  ['recent', { updatedAt: -1, _id: -1 }],
  ['oldest', { createdAt: 1, _id: 1 }],
  ['name', { registeredName: 1, _id: 1 }],
]);

async function listForReview(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 25 : Number(query.limit);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ValidationError('Invalid pagination');
  }
  const sort = reviewSorts.get(query.sort ?? 'recent');
  if (!sort) throw new ValidationError('Invalid business account sort');
  const filter = {};
  // Walk-in order accounts are procurement intake, not applications — they
  // surface through their requests, not the accounts review queue.
  if (query.status) {
    if (!STATUSES.includes(query.status)) throw new ValidationError('Invalid business account status');
    filter.status = query.status;
  } else {
    filter.status = { $ne: 'walk_in' };
  }
  if (query.q) {
    const queryText = cleanString(query.q, 120, 'Search');
    if (queryText) {
      const literal = new RegExp(queryText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = ['registeredName', 'tradingName', 'contactName', 'email', 'phone', 'cacNumber', 'city', 'state']
        .map(field => ({ [field]: literal }));
    }
  }
  const [accounts, total] = await Promise.all([
    Account.find(filter).select('-members -invitations -history -documents').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Account.countDocuments(filter),
  ]);
  return { accounts, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function reviewAccount(req, accountId) {
  const account = await Account.findById(accountId).lean();
  if (!account) throw new NotFoundError('Business account not found');
  const { status, tier, reviewNote, membershipExpiresAt, accountManagerId } = req.body;
  const note = reviewNote === undefined ? undefined : cleanString(reviewNote, 2000, 'Review note');
  const changes = {};
  if (status !== undefined && status !== account.status) {
    if (!REVIEW_TRANSITIONS[account.status]?.includes(status)) throw new ConflictError('This application cannot move to the requested status');
    if (['additional_information_required', 'rejected', 'suspended'].includes(status) && !note) {
      throw new ValidationError('Provide a reason for this application status');
    }
    changes.status = status;
    changes.reviewNote = note || '';
  }
  if (tier !== undefined && tier !== account.tier) {
    if ((changes.status || account.status) !== 'approved') throw new ConflictError('Approve the business account before changing the membership tier');
    const policy = typeof tier === 'string' && await findTier(tier);
    if (!policy) throw new ValidationError('Choose an active membership tier');
    changes.tier = tier;
    changes.membershipExpiresAt = policy.expiryDays ? new Date(Date.now() + policy.expiryDays * 86400000) : null;
  }
  if (membershipExpiresAt !== undefined) {
    const date = membershipExpiresAt === null ? null
      : typeof membershipExpiresAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(membershipExpiresAt) ? new Date(membershipExpiresAt) : NaN;
    if (date !== null && !Number.isFinite(Number(date))) throw new ValidationError('Invalid membership expiry date');
    changes.membershipExpiresAt = date;
  }
  if (accountManagerId !== undefined) {
    if (accountManagerId !== null && (!isValidObjectId(accountManagerId) || !await User.exists({
      _id: accountManagerId, role: { $in: ['admin', 'super_admin'] }, tenant: null, status: 'active',
    }))) throw new ValidationError('Choose an active platform account manager');
    changes.accountManagerId = accountManagerId;
  }
  if (note !== undefined) changes.reviewNote = note;
  if (Object.keys(changes).length === 0) return account;

  const updated = await updateAccount(revisionFilter(account), {
    $set: changes,
    $push: { history: { actor: req.user._id, status: changes.status, tier: changes.tier, previousTier: changes.tier ? account.tier : undefined, note } },
  });
  if (changes.status) await notifyStatus(updated, updated.members.filter(member => ['owner', 'admin'].includes(member.role)).map(member => member.user));
  await AuditLog.create({
    actorUserId: req.user._id, actorRole: req.user.role, action: 'BUSINESS_ACCOUNT_REVIEW',
    actionCategory: 'update', targetType: 'BusinessAccount', targetId: account._id,
    justification: note,
    changes: { before: { status: account.status, tier: account.tier }, after: { status: updated.status, tier: updated.tier } },
  }).catch(() => console.error('Business audit log write failed', String(account._id)));
  return updated;
}

module.exports = { createAccount, saveProfile, submitAccount, listForReview, reviewAccount, memberFilter, updateAccount };
