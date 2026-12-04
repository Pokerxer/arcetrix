'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const User = require('../models/User');
const Order = require('../models/Order');
const Claim = require('../models/MarketplacePaymentClaim');
const Quotation = require('../models/WhatsAppQuotation');
const links = require('../services/customerPaymentLink');
const checkout = require('../services/marketplacePaymentTrust');
const invoices = require('../services/whatsappOrderInvoice');
const quotations = require('../services/whatsappQuotationPayment');

const customerId = '507f1f77bcf86cd799439011';
const orderId = '507f191e77bcf86cd799439990';
const quoteId = '5b216593-860d-4f65-a272-0671aca4fd30';
const reusableUrl = 'https://drinksharbour.com/my-account/pay/customer-link';

test('generates one reusable URL and requires ownership of the customer account', async t => {
  let slug;
  const createdAt = new Date('2026-11-01T00:00:00Z');
  t.mock.method(User, 'updateOne', async (filter, update) => {
    assert.deepEqual(filter, { _id: customerId, role: 'customer', tenant: null, status: 'active', marketplacePaymentLink: null });
    slug ??= update.$set.marketplacePaymentLink;
  });
  t.mock.method(User, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: customerId, marketplacePaymentLink: slug, email: 'customer@example.com', createdAt }) }) }));
  t.mock.method(User, 'exists', async filter => filter._id === customerId && filter.marketplacePaymentLink === slug);
  const attach = t.mock.method(Quotation, 'updateMany', async (filter, update) => {
    assert.equal(filter.customerAccount, null);
    assert.deepEqual(filter.createdAt, { $gte: createdAt });
    assert.equal(filter['customer.email'].test('CUSTOMER@example.com'), true);
    assert.equal(filter['customer.email'].test('other@example.com'), false);
    assert.equal(update.$set.customerAccount, customerId);
  });

  const first = await links.get(customerId, { create: true });
  assert.equal(new URL(first).origin, 'https://www.drinksharbour.com');
  assert.match(first, /\/my-account\/pay\/[a-f0-9]{48}$/);
  assert.equal(await links.get(customerId, { create: true }), first);
  assert.equal(await links.get(customerId), first);
  assert.equal(attach.mock.callCount(), 2);
  await links.authorizeCustomer({ _id: customerId }, slug);
  await assert.rejects(links.authorizeCustomer({ _id: orderId }, slug), { statusCode: 404 });
});

test('staff reuse the same account URL for quotations and orders without initializing a charge', async t => {
  t.mock.method(links, 'get', async id => {
    assert.equal(id, customerId);
    return reusableUrl;
  });
  t.mock.method(require('../services/orderAccess'), 'audit', async () => {});
  t.mock.method(checkout, 'findCheckoutClaim', async () => null);
  t.mock.method(checkout, 'initialize', async () => assert.fail('Unexpected charge'));
  t.mock.method(Quotation, 'findById', () => ({ lean: async () => ({
    _id: quoteId, createdBy: orderId, total: 1500, customerAccount: customerId,
    customer: { email: 'customer@example.com' },
  }) }));
  t.mock.method(Order, 'findById', () => ({ populate: async () => ({
    _id: orderId, user: customerId, source: 'manual', originChannel: 'whatsapp',
    totalAmount: 1500, currency: 'NGN', paymentStatus: 'pending',
  }) }));

  const quote = await quotations.generate(quoteId, { preferCustomerLink: true });
  const order = await invoices.issueInvoice(orderId, { _id: orderId }, { send: false, preferCustomerLink: true });
  assert.equal(quote.customerPaymentUrl, reusableUrl);
  assert.equal(order.customerPaymentUrl, reusableUrl);
});

test('only the order owner can start a checkout and the requested installment uses the current balance', async t => {
  const order = {
    _id: orderId, user: customerId, source: 'manual', originChannel: 'whatsapp', currency: 'NGN',
    totalAmount: 1500, paymentStatus: 'pending', whatsappPaymentReceipts: [{ amount: 200 }],
  };
  t.mock.method(Order, 'findOne', filter => ({ populate: async () => filter.user === customerId ? order : null }));
  t.mock.method(Order, 'updateOne', async () => ({ matchedCount: 1 }));
  t.mock.method(Claim, 'updateOne', async () => {});
  t.mock.method(require('../services/orderAccess'), 'audit', async () => {});
  const initialized = t.mock.method(checkout, 'initialize', async (provider, actor, amount, currency, email, metadata, key, binding) => {
    assert.equal(amount, 555.25);
    assert.equal(binding.orderId, orderId);
    return { reference: 'test-order-reference', authorizationUrl: 'https://checkout.example.com' };
  });

  await assert.rejects(invoices.issueInvoice(orderId, { _id: orderId }, { customerId: orderId, send: false }), { statusCode: 404 });
  await assert.rejects(invoices.issueInvoice(orderId, { _id: customerId }, { customerId, amount: 1300.01, send: false }), { statusCode: 400 });
  await assert.rejects(invoices.issueInvoice(orderId, { _id: customerId }, { customerId, amount: 50, send: false }), /payments start at/);
  await assert.rejects(invoices.issueInvoice(orderId, { _id: customerId }, { customerId, amount: 1250, send: false }), /leave at least/);
  const payment = await invoices.issueInvoice(orderId, { _id: customerId }, { customerId, amount: 555.25, send: false });
  assert.equal(payment.authorizationUrl, 'https://checkout.example.com');
  assert.equal(initialized.mock.callCount(), 1);
});

test('a customer cannot spend a pending order-bound claim on a new marketplace order', async t => {
  const reference = 'dhm-' + 'a'.repeat(46);
  const claim = {
    _id: `korapay:platform:${reference}`, order: orderId, user: customerId,
    state: 'ready', provider: 'korapay', account: 'platform', amount: 1500, currency: 'NGN',
    expiresAt: new Date(Date.now() + 60000),
  };
  t.mock.method(Claim, 'findById', () => ({
    lean: async () => claim,
    session: async () => claim,
  }));
  const payments = require('../services/payment.service');
  const verify = t.mock.method(payments, 'verifyKorapayCharge', async () => ({
    success: true, data: {
      reference, amount: 1500, currency: 'NGN',
      metadata: { kind: 'marketplace_order', userId: customerId, paymentAccount: 'platform' },
    },
  }));
  const details = { method: 'korapay', reference };
  const actor = { _id: customerId };
  const totals = { totalAmount: 1500, currency: 'NGN' };
  await assert.rejects(checkout.evidence(details, actor, totals), /reserved for another order/);
  await assert.rejects(checkout.evidence(details, actor, { ...totals, _id: customerId }), /reserved for another order/);
  assert.equal(verify.mock.callCount(), 0);
  const proof = await checkout.evidence(details, actor, { ...totals, _id: orderId });
  await assert.rejects(checkout.claimReceipt(proof, { _id: customerId, items: [] }, {}), /reserved for another order/);
  assert.equal(verify.mock.callCount(), 1);
});

test('a quotation return verifies only the signed-in customer’s quotation and accepts a webhook replay', async t => {
  const reference = 'dhm-' + 'b'.repeat(46);
  const slug = 'c'.repeat(48);
  const claim = {
    _id: `korapay:platform:${reference}`, quotation: quoteId,
    order: null, user: orderId, state: 'ready', reference,
    provider: 'korapay', account: 'platform', amount: 1500, currency: 'NGN',
    expiresAt: new Date(Date.now() + 60000),
  };
  t.mock.method(User, 'exists', async filter => filter.marketplacePaymentLink === slug);
  t.mock.method(Quotation, 'findOne', filter => ({
    lean: async () => filter.customerAccount === customerId && filter._id === quoteId ? { _id: quoteId, total: 1500 } : null,
  }));
  t.mock.method(Claim, 'findById', id => ({ lean: async () => id === claim._id ? { ...claim } : null }));
  const payments = require('../services/payment.service');
  let paid = false;
  const gateway = t.mock.method(payments, 'verifyKorapayCharge', async () => ({
    success: paid, data: {
      reference, amount: 1500, currency: 'NGN',
      metadata: { kind: 'marketplace_order', userId: orderId, paymentAccount: 'platform', quotationId: quoteId },
    },
  }));
  t.mock.method(Claim, 'updateOne', async (filter, update) => {
    assert.equal(filter.quotation, quoteId);
    Object.assign(claim, update.$set);
    return { matchedCount: 1, modifiedCount: 1 };
  });

  const controller = require('../controllers/customerPaymentLink.controller');
  const verify = (userId, body = { reference }) => {
    const res = { status() { return this; }, json(value) { this.body = value; } };
    return controller.verifyQuotation({ params: { slug }, user: { _id: userId }, body }, res, error => { throw error; })
      .then(() => res.body.data);
  };
  await assert.rejects(verify(orderId), { statusCode: 404 });
  assert.equal(gateway.mock.callCount(), 0);
  await assert.rejects(verify(customerId), { statusCode: 409 });
  assert.equal(claim.state, 'ready');
  paid = true;
  assert.deepEqual(await verify(customerId), { paid: true });
  assert.deepEqual(await verify(customerId), { paid: true });
  assert.equal(claim.state, 'allocated');
  assert.equal(gateway.mock.callCount(), 2);
});

test('a reviewed channel mismatch is rejected before a new invoice charge or funding row', async t => {
  const commitments = require('../services/marketCommitment');
  const Funding = require('../models/CheckoutDebit');
  const channel = {
    code: 'NG_MARKET', currency: 'NGN', paymentOwner: { provider: 'korapay', account: 'platform' },
  };
  t.mock.method(commitments, 'collectionSnapshot', async () => channel);
  t.mock.method(Funding, 'findById', () => ({ lean: async () => null }));
  t.mock.method(Claim, 'findById', () => ({ lean: async () => null }));
  const createFunding = t.mock.method(Funding, 'create', async () => assert.fail('Unexpected funding insert'));

  await assert.rejects(checkout.initialize('korapay', { _id: customerId }, 1500, 'NGN',
    'customer@example.com', {}, 'test-order-invoice', {
      orderId, orderChannelSnapshot: { ...channel, paymentOwner: { provider: 'bank_transfer', account: 'platform' } },
    }), /channel differs from order/);
  assert.equal(createFunding.mock.callCount(), 0);
});

test('quotation checkout returns to the same public customer link even with local frontend config', async t => {
  const slug = 'f'.repeat(48);
  const original = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'http://localhost:3002';
  t.after(() => {
    if (original === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = original;
  });
  t.mock.method(links, 'authorizeCustomer', async () => {});
  t.mock.method(quotations, 'generate', async (id, options) => {
    assert.equal(id, quoteId);
    assert.equal(options.customerId, customerId);
    assert.equal(options.callbackUrl, `https://www.drinksharbour.com/my-account/pay/${slug}`);
    return { authorizationUrl: 'https://checkout.korapay.com/quote', paid: false };
  });
  const res = { status() { return this; }, json(data) { this.body = data; } };
  await require('../controllers/customerPaymentLink.controller').checkout({
    params: { slug, kind: 'quotation', id: quoteId }, user: { _id: customerId },
  }, res, error => { throw error; });
  assert.equal(res.body.data.url, 'https://checkout.korapay.com/quote');
});
