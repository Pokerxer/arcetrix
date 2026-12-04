'use strict';

const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const { publicMarketplaceUrl } = require('../utils/frontendUrl');
const { escapeRegex } = require('../utils/escapeRegex');
const { NotFoundError } = require('../utils/errors');

const linkField = 'marketplacePaymentLink';
const scope = { role: 'customer', tenant: null, status: 'active' };
const slugPattern = /^[a-f0-9]{48}$/;
const urlFor = slug => publicMarketplaceUrl(`/my-account/pay/${slug}`);

async function get(customerId, { create = false, actor } = {}) {
  if (!mongoose.isObjectIdOrHexString(customerId)) return null;
  const filter = { ...scope, _id: customerId };
  if (create) {
    const result = await User.updateOne({ ...filter, [linkField]: null }, {
      $set: { [linkField]: randomBytes(24).toString('hex') },
    });
    if (result?.modifiedCount && actor) {
      await require('../models/AuditLog').create({
        actorUserId: actor._id, actorRole: actor.role, action: 'marketplace_customer_payment_link_created',
        actionCategory: 'auth', targetType: 'User', targetId: customerId,
        justification: 'Authorized platform customer payment link creation',
      });
    }
  }
  const customer = await User.findOne(filter).select(create ? `${linkField} email createdAt` : linkField).lean();
  if (create && !customer) throw new NotFoundError('Customer not found');
  if (create && customer.email && customer.createdAt) {
    // Existing quotes may predate explicit account binding. Match the exact
    // saved email only for quotes issued during the lifetime of this account.
    await require('../models/WhatsAppQuotation').updateMany({
      customerAccount: null,
      business: null,
      'customer.email': new RegExp(`^${escapeRegex(customer.email)}$`, 'i'),
      createdAt: { $gte: customer.createdAt },
    }, { $set: { customerAccount: customer._id } }, { overwriteImmutable: true });
  }
  return customer?.[linkField] ? urlFor(customer[linkField]) : null;
}

async function authorizeCustomer(user, slug) {
  if (!slugPattern.test(slug) || !await User.exists({ ...scope, _id: user._id, [linkField]: slug })) {
    throw new NotFoundError('This payment link is unavailable for your account');
  }
}

module.exports = { get, authorizeCustomer, urlFor };
