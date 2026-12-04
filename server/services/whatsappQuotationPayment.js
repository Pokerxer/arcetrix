'use strict';

const Claim = require('../models/MarketplacePaymentClaim');
const Quotation = require('../models/WhatsAppQuotation');
const trust = require('./marketplacePaymentTrust');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');

const provider = 'korapay';
const currency = 'NGN';
const { KORAPAY_MINIMUM, minor } = require('./whatsappInvoiceBalance');

async function generate(quotationId, { customerId, preferCustomerLink = false, callbackUrl } = {}) {
  const quote = customerId
    ? await Quotation.findOne({ _id: quotationId, customerAccount: customerId }).lean()
    : await Quotation.findById(quotationId).lean();
  if (!quote || quote.business) throw new NotFoundError('Quotation not found');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(quote.customer?.email || '')) {
    throw new ValidationError('Save a quotation with the customer’s email to generate a payment link');
  }
  if (!Number.isSafeInteger(minor(quote.total)) || minor(quote.total) < 1) {
    throw new ValidationError('Quotation total must be greater than zero');
  }

  // Bind retries to the quote's original creator so different admins reuse
  // the same charge. Only the saved quotation total is used.
  const owner = { _id: quote.createdBy };
  const requestKey = `wa-quotation-${quote._id}`;
  const claim = await trust.findCheckoutClaim(provider, owner, requestKey);
  if (claim && (claim.quotation !== quote._id || claim.currency !== currency || minor(claim.amount) !== minor(quote.total))) {
    throw new ConflictError('Existing payment does not match this quotation');
  }
  if (claim?.state === 'allocated') return { paid: true, reference: claim.reference, amount: quote.total, currency };
  if (preferCustomerLink) {
    const customerPaymentUrl = await reusableLink(quote);
    if (customerPaymentUrl) return { paid: false, customerPaymentUrl, amount: quote.total, currency };
  }
  if (customerId && quote.total < KORAPAY_MINIMUM) {
    throw new ValidationError(`KoraPay payments start at ₦${KORAPAY_MINIMUM}`);
  }
  if (claim && !trust.isLegacyKorapayRetry(claim) && (claim.state !== 'ready' || !claim.expiresAt || new Date(claim.expiresAt) <= new Date())) {
    throw new ConflictError('This quotation payment link requires reconciliation. Check the KoraPay transaction before charging again.');
  }

  if (!quote.paymentLocked && !claim) {
    // Race the edit on the same document before creating the external charge.
    const locked = await Quotation.updateOne({
      _id: quote._id, revision: quote.revision || { $in: [0, null] },
    }, { $set: { paymentLocked: true } });
    if (!locked.matchedCount) throw new ConflictError('The quotation changed. Reload it before starting payment.');
  }
  const payment = await trust.initialize(provider, owner, quote.total, currency, quote.customer.email,
    { customerName: quote.customer.fullName }, requestKey, { quotationId: quote._id, callbackUrl });
  if (!payment.authorizationUrl) throw new ConflictError('KoraPay did not return a checkout URL');
  return { paid: false, authorizationUrl: payment.authorizationUrl, reference: payment.reference, amount: quote.total, currency };
}

async function reusableLink(quote) {
  const links = require('./customerPaymentLink');
  if (quote.customerAccount) return links.get(quote.customerAccount);

  // Older quotations have only a contact snapshot. Attach the account when
  // staff request a payment link, using an exact email and a predating account.
  const customer = await require('../models/User').findOne({
    role: 'customer', tenant: null, status: 'active',
    email: quote.customer.email.trim().toLowerCase(), createdAt: { $lte: quote.createdAt },
  }).select('_id').lean();
  if (!customer) return null;
  const url = await links.get(customer._id);
  if (!url) return null;
  const result = await Quotation.updateOne({ _id: quote._id, customerAccount: null, 'customer.email': quote.customer.email },
    { $set: { customerAccount: customer._id } }, { overwriteImmutable: true });
  if (result.modifiedCount) return url;
  const current = await Quotation.findById(quote._id).select('customerAccount').lean();
  return links.get(current?.customerAccount);
}

async function settle(claim, customerId) {
  if (claim.provider !== provider || claim.account !== 'platform') throw new ConflictError('Invalid quotation payment account');
  const quote = customerId
    ? await Quotation.findOne({ _id: claim.quotation, customerAccount: customerId }).lean()
    : await Quotation.findById(claim.quotation).lean();
  if (!quote || quote.business) throw new NotFoundError('Quotation not found');
  if (claim.state === 'allocated') return;
  const proof = await trust.evidence({ method: provider, reference: claim.reference }, { _id: claim.user }, {
    quotationId: quote._id, totalAmount: quote.total, currency,
  });
  const result = await Claim.updateOne(
    { _id: proof.identity, quotation: quote._id, order: null, state: { $in: ['ready', 'uncertain', 'initializing'] } },
    { $set: { state: 'allocated', receipt: proof.receipt }, $unset: { issue: 1 } },
  );
  if (!result.matchedCount && !result.modifiedCount && !await Claim.exists({
    _id: proof.identity, quotation: quote._id, state: 'allocated',
  })) {
    throw new ConflictError('Quotation payment requires reconciliation');
  }
}

module.exports = { generate, settle };
