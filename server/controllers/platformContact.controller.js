'use strict';

const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const Wallet = require('../models/PlatformWalletTransaction');
const Loyalty = require('../models/PlatformLoyaltyTransaction');
const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');
const { platformIdentity } = require('../utils/customerIdentity');
const { escapeRegex } = require('../utils/escapeRegex');
const {
  buildContactFilter, normalizeEcommerceUser, parseOrderListQuery, summarizeSpending,
  summarizeWallet, summarizeLoyalty, isValidEmail, normalizeEmail, normalizePhone, SETTABLE_STATUSES, WALLET_TX_TYPES, LOYALTY_TX_TYPES,
} = require('../services/contact.helpers');

const projection = 'firstName lastName email phone avatar status platformWalletBalance loyaltyPoints createdAt updatedAt +platformContactNotes';
const scope = { tenant: null, role: 'customer', status: { $ne: 'deleted' } };
const orderScope = {
  tenant: null,
  $or: [{ source: { $in: ['web', 'app', null] } }, { source: 'manual', originChannel: 'whatsapp' }],
};
const spend = order => order.paymentStatus === 'paid' && !['cancelled', 'failed', 'refunded'].includes(order.status)
  ? Number(order.totalAmount || 0) : 0;
const totalsSelect = 'user status paymentStatus totalAmount';

function present(user, orders = []) {
  const id = String(user._id);
  return {
    ...normalizeEcommerceUser(user),
    source: 'platform', key: `platform:${id}`, ids: { platform: id },
    walletBalance: user.platformWalletBalance ?? 0,
    loyaltyPoints: user.loyaltyPoints ?? 0,
    notes: user.platformContactNotes ?? '',
    totalOrders: orders.length,
    totalSpent: orders.reduce((sum, order) => sum + spend(order), 0),
  };
}

async function loadAccount(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new ValidationError('Invalid contact ID');
  const user = await User.findOne({ ...scope, _id: id }).select(projection).lean();
  if (!user) throw new NotFoundError('Contact not found');
  return user;
}

exports.list = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
  const { ecommerce: filter } = buildContactFilter(null, { status: req.query.status, search });
  if (search.includes(' ')) filter.$or.push({
    $and: search.split(/\s+/).map(part => {
      const match = new RegExp(escapeRegex(part), 'i');
      return { $or: [{ firstName: match }, { lastName: match }] };
    }),
  });
  const { page, limit, skip } = parseOrderListQuery({ ...req.query, limit: 50 });
  const [users, total] = await Promise.all([
    User.find(filter).select(projection).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const orders = await Order.find({ ...orderScope, user: { $in: users.map(user => user._id) } }).select(totalsSelect).lean();
  const byUser = new Map();
  for (const order of orders) {
    const id = String(order.user);
    if (!byUser.has(id)) byUser.set(id, []);
    byUser.get(id).push(order);
  }
  const contacts = users.map(user => present(user, byUser.get(String(user._id))));
  successResponse(res, {
    contacts,
    stats: {
      total, instore: 0, ecommerce: 0, both: 0,
      totalSpent: contacts.reduce((sum, contact) => sum + contact.totalSpent, 0),
      loyaltyPoints: contacts.reduce((sum, contact) => sum + contact.loyaltyPoints, 0),
    },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.detail = asyncHandler(async (req, res) => {
  const user = await loadAccount(req.params.id);
  const orders = await Order.find({ ...orderScope, user: user._id }).select(totalsSelect).lean();
  successResponse(res, { contact: present(user, orders) });
});

exports.create = asyncHandler(async (req, res) => {
  const customer = await require('../services/whatsappCustomers').saveCustomer(req.body);
  successResponse(res, { contact: present(await loadAccount(customer._id)) }, 'Contact saved', 201);
});

function contactChanges(body, user) {
  const { status, notes } = body;
  if (status !== undefined && !SETTABLE_STATUSES.includes(status)) throw new ValidationError('Invalid contact status');
  if (notes !== undefined && (typeof notes !== 'string' || notes.length > 5000)) throw new ValidationError('Notes must be at most 5,000 characters');

  const changes = {};
  for (const [field, label] of [['firstName', 'First name'], ['lastName', 'Last name']]) {
    const value = body[field];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.trim().length > 50 || (field === 'firstName' && !value.trim())) {
      throw new ValidationError(`${label} must be ${field === 'firstName' ? 'between 1 and' : 'at most'} 50 characters`);
    }
    if (value.trim() !== (user[field] ?? '')) changes[field] = value.trim();
  }
  if (changes.firstName !== undefined || changes.lastName !== undefined) {
    changes.displayName = [changes.firstName ?? user.firstName, changes.lastName ?? user.lastName].filter(Boolean).join(' ').slice(0, 80);
  }
  if (body.phone !== undefined) {
    if (typeof body.phone !== 'string' || body.phone.trim().length > 35 ||
        (body.phone.trim() && !/^\d{7,15}$/.test(normalizePhone(body.phone)))) {
      throw new ValidationError('Enter a valid phone number');
    }
    if (body.phone.trim() !== (user.phone ?? '')) changes.phone = body.phone.trim();
  }
  if (body.email !== undefined) {
    if (!isValidEmail(body.email) || body.email.trim().length > 254) throw new ValidationError('Enter a valid email address');
    const email = normalizeEmail(body.email);
    if (email !== user.email) changes.email = email;
  }
  if (status !== undefined && status !== user.status) changes.status = status;
  if (notes !== undefined && notes.trim() !== (user.platformContactNotes ?? '')) changes.platformContactNotes = notes.trim();
  return changes;
}

exports.update = asyncHandler(async (req, res) => {
  const user = await loadAccount(req.params.id);
  const changes = contactChanges(req.body ?? {}, user);
  const emailChanged = changes.email !== undefined;
  if (emailChanged && await User.exists({ ...platformIdentity(), _id: { $ne: user._id }, email: changes.email })) {
    throw new ConflictError('Email is already in use');
  }

  if (Object.keys(changes).length) {
    const update = { $set: { ...changes, updatedBy: req.user._id } };
    if (emailChanged) {
      // Access JWTs record issuance in whole seconds. Include the current second
      // in the cutoff so tokens issued just before this change are invalidated.
      update.$set.passwordChangedAt = new Date((Math.floor(Date.now() / 1000) + 1) * 1000);
      update.$set.isEmailVerified = false;
      update.$set.loginScope = 'platform';
      update.$unset = {
        emailVerificationToken: '', emailVerificationExpires: '',
        passwordResetToken: '', passwordResetExpires: '',
      };
    }

    const filter = { ...scope, _id: user._id, status: user.status, email: user.email };
    if (user.updatedAt) filter.updatedAt = user.updatedAt;
    const persist = async session => {
      const result = await User.updateOne(filter, update, { runValidators: true, session });
      if (!result.matchedCount) throw new ConflictError('Contact changed. Reload the contact and try again.');
      if (emailChanged || (changes.status && changes.status !== 'active')) {
        const reason = changes.status && changes.status !== 'active' ? 'account_suspended' : 'admin_revoke';
        await require('../models/RefreshToken').revokeAllForUser(user._id, req.user._id, reason, { session });
      }
    };

    try {
      if (emailChanged) await User.db.transaction(persist);
      else await persist();
    } catch (error) {
      if (emailChanged && error.code === 11000) throw new ConflictError('Email is already in use');
      throw error;
    }
  }

  const orders = await Order.find({ ...orderScope, user: user._id }).select(totalsSelect).lean();
  successResponse(res, { contact: present({ ...user, ...changes }, orders) });
});

exports.orders = asyncHandler(async (req, res) => {
  const user = await loadAccount(req.params.id);
  const base = { ...orderScope, user: user._id };
  const { match, page, limit, skip } = parseOrderListQuery(req.query);
  const filter = { ...base, ...match };
  const [all, total, orders] = await Promise.all([
    Order.find(base).select(totalsSelect).lean(),
    Order.countDocuments(filter),
    Order.find(filter).sort({ placedAt: -1, _id: -1 }).skip(skip).limit(limit)
      .populate('user', 'firstName lastName email').populate('items.product', 'name images').lean(),
  ]);
  const contact = present(user, all);
  successResponse(res, {
    contact,
    orders: orders.map(order => require('../services/orderAccess').project(order, req.user)),
    stats: {
      count: contact.totalOrders, totalSpent: contact.totalSpent,
      delivered: all.filter(order => order.status === 'delivered').length,
      cancelled: all.filter(order => order.status === 'cancelled').length,
    },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

exports.spending = asyncHandler(async (req, res) => {
  const user = await loadAccount(req.params.id);
  const orders = await Order.find({ ...orderScope, user: user._id })
    .select('totalAmount paymentStatus status paymentMethod placedAt createdAt items')
    .populate('items.product', 'name').populate('items.subproduct', 'name').lean();
  successResponse(res, {
    contact: present(user, orders),
    spending: summarizeSpending(orders.filter(order => spend(order) > 0)),
  });
});

function ledger(Model, balanceKey, types, summarize) {
  return asyncHandler(async (req, res) => {
    const user = await loadAccount(req.params.id);
    const contact = present(user);
    const base = { userId: user._id };
    const { match, page, limit, skip } = parseOrderListQuery({ ...req.query, status: undefined });
    const filter = {
      ...base,
      ...(match.placedAt ? { createdAt: match.placedAt } : {}),
      ...(types.includes(req.query.type) ? { type: req.query.type } : {}),
    };
    const [all, total, transactions] = await Promise.all([
      Model.find(base).select('type amount points createdAt').lean(),
      Model.countDocuments(filter),
      Model.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit)
        .select('type amount points balanceAfter reason reference createdAt createdBy relatedOrder')
        .populate('createdBy', 'firstName lastName').populate('relatedOrder', 'orderNumber').lean(),
    ]);
    const balance = contact[balanceKey];
    successResponse(res, {
      contact, balance, instoreOnly: false,
      stats: { balance, ...summarize(all) },
      transactions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  });
}

exports.wallet = ledger(Wallet, 'walletBalance', WALLET_TX_TYPES, summarizeWallet);
exports.loyalty = ledger(Loyalty, 'loyaltyPoints', [...LOYALTY_TX_TYPES, 'referral'],
  rows => summarizeLoyalty(rows.map(row => row.type === 'referral' ? { ...row, type: 'bonus' } : row)));
