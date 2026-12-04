'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateQuote, collectibleAmount, deliveryRate } = require('../services/businessCommercePricing');

test('business quote delivery uses the published zone rate for the business location', () => {
  assert.equal(deliveryRate('FCT - Abuja', 'Wuse II', 500_000), 2_500);
  assert.equal(deliveryRate('Lagos', 'Ikeja', 500_000), 20_000);
  assert.equal(deliveryRate('FCT - Abuja', 'Abuja Municipal', 2_000_000), 0); // free threshold
  assert.equal(deliveryRate('', '', 500_000), 0); // unknown location prices nothing
});

test('customer decisions notify the platform team', async (t) => {
  const mongoose = require('mongoose');
  const quotes = require('../services/businessCommerceQuotes');
  const Quote = require('../models/WhatsAppQuotation');
  const BusinessRequest = require('../models/BusinessRequest');
  const mail = require('../services/email.service');
  const id = '507f1f77bcf86cd799439011';
  const chain = result => ({ select() { return this; }, session() { return this; }, lean: async () => result });
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Quote, 'findOneAndUpdate', () => chain({
    _id: 'business-abcdefgh-0000', business: {
      status: 'accepted', request: id, organization: id, registeredName: 'DrinksHub',
      responseReason: 'Prices work for us',
    },
  }));
  t.mock.method(BusinessRequest, 'updateOne', async () => ({ modifiedCount: 1 }));
  const send = t.mock.method(mail, 'sendEmail', async () => ({ success: true, messageId: 'provider-id' }));

  await quotes.respond({ _id: 'business-abcdefgh-0000', lines: [], business: { request: id, organization: id, status: 'sent', validUntil: new Date('2099-01-01') } },
    { _id: id }, { action: 'accept', ageVerified: true });

  assert.equal(send.mock.callCount(), 1);
  assert.equal(send.mock.calls[0].arguments[0].to, 'support@drinksharbour.com');
  assert.match(send.mock.calls[0].arguments[0].subject, /DrinksHub accepted quotation/);
  assert.match(send.mock.calls[0].arguments[0].text, /Prices work for us/);
});

const items = [
  { _id: 'one', name: 'Reference beverage', brand: 'Maker', quantity: 5, unit: 'case', size: '750 ml', allowAlternatives: true },
  { _id: 'two', name: 'Unlisted beverage', quantity: 2, unit: 'bottle' },
];
const request = { items, allowPartial: true };
const body = {
  lines: [{ requestItem: 'one', quantity: 3, unitPrice: 1000.11, discountAmount: 100.01, taxAmount: 217.52 }],
  validUntil: '2100-01-01T00:00:00Z',
  shippingFee: 250,
  packagingFee: 50,
  depositAmount: 1000,
};

test('quote totals are calculated from line prices and server-side request identity', () => {
  const quote = calculateQuote(request, { ...body, total: 5 });
  assert.equal(quote.subtotal, 3000.33);
  assert.equal(quote.discountTotal, 100.01);
  assert.equal(quote.taxAmount, 217.52);
  assert.equal(quote.total, 3417.84);
  assert.equal(quote.lines[0].productName, items[0].name);
});

test('quote disallows duplicate items, unrequested quantities, impermissible substitutions and precision beyond kobo', () => {
  const quote = line => calculateQuote(request, { ...body, lines: [line] });
  const line = body.lines[0];
  assert.throws(() => calculateQuote(request, { ...body, lines: [line, line] }), /duplicate/i);
  assert.throws(() => quote({ ...line, quantity: 6 }), /quantity/i);
  assert.throws(() => quote({ ...line, requestItem: 'two', quantity: 2, substitution: { productName: 'Other' } }), /substitution/i);
  assert.throws(() => quote({ ...line, unitPrice: 1.001 }), /unit price/i);
  assert.throws(() => calculateQuote({ ...request, allowPartial: false }, body), /partial/i);
});

test('installments use authorized deposits and collect only the open balance', () => {
  const quote = { total: 2000, depositAmount: 800 };
  assert.equal(collectibleAmount(quote, 0, 'deposit'), 800);
  assert.equal(collectibleAmount(quote, 800, 'balance'), 1200);
  assert.throws(() => collectibleAmount(quote, 800, 'deposit'), /deposit/i);
  assert.throws(() => collectibleAmount(quote, 2000, 'balance'), /balance/i);
});

test('verified installments fund one scoped Order and webhook replays do not add a receipt', async t => {
  const mongoose = require('mongoose');
  const Quote = require('../models/WhatsAppQuotation');
  const Claim = require('../models/MarketplacePaymentClaim');
  const Order = require('../models/Order');
  const BusinessRequest = require('../models/BusinessRequest');
  const trust = require('../services/marketplacePaymentTrust');
  const payments = require('../services/businessCommercePayments');
  const requestId = new mongoose.Types.ObjectId();
  const orgId = new mongoose.Types.ObjectId();
  const actorId = new mongoose.Types.ObjectId();
  const itemId = new mongoose.Types.ObjectId();
  const quote = {
    _id: 'business-77e7f024-b730-4c59-a351-a8694fb18ce3',
    subtotal: 2300, total: 2300, shippingFee: 0, customer: { email: 'buyer@example.com' },
    lines: [{ requestItem: itemId, productName: 'Custom case', quantity: 1, unitPrice: 2300 }],
    business: { organization: orgId, request: requestId, respondedBy: actorId, status: 'awaiting_payment', receipts: [] },
  };
  const queried = (value) => {
    const chain = { session: () => chain, lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
    return chain;
  };
  let savedOrder;
  const updates = [];
  const session = { withTransaction: async fn => fn(), endSession: async () => {} };
  t.mock.method(mongoose, 'startSession', async () => session);
  t.mock.method(Quote, 'findOne', filter => {
    assert.equal(filter._id, quote._id);
    if (filter['business.organization']) assert.equal(filter['business.organization'], orgId);
    return queried(quote);
  });
  t.mock.method(Quote, 'updateOne', async (filter, update) => {
    assert.equal(filter['business.activeCharge.reference'], quote.business.activeCharge.reference);
    quote.business.order = update.$set['business.order'];
    quote.business.status = update.$set['business.status'];
    quote.business.receipts.push(update.$push['business.receipts']);
    delete quote.business.activeCharge;
    return { modifiedCount: 1 };
  });
  t.mock.method(BusinessRequest, 'updateOne', async (filter, change) => {
    assert.deepEqual([filter._id, filter.organization, filter.acceptedQuote], [requestId, orgId, quote._id]);
    updates.push(change.$set.status);
    return { modifiedCount: 1 };
  });
  t.mock.method(Claim, 'updateOne', async (filter, update) => {
    assert.equal(filter.quotation, quote._id);
    assert.equal(update.$set.state, 'allocated');
    return { modifiedCount: 1 };
  });
  t.mock.method(Order, 'findOne', filter => {
    assert.equal(filter.businessOrganization, orgId);
    assert.equal(filter.businessQuote, quote._id);
    return queried(savedOrder);
  });
  t.mock.method(Order.prototype, 'save', async function () {
    await this.validate();
    assert.equal(this.items[0].product, undefined);
    assert.equal(this.items[0].productName, 'Custom case');
    assert.equal(this.businessOrganization, orgId);
    assert.equal(this.$locals.deferAccounting, true);
    savedOrder = this;
    return this;
  });
  const verified = t.mock.method(trust, 'evidence', async ({ reference }, actor, proof) => {
    assert.equal(String(actor._id), String(actorId));
    assert.equal(proof.quotationId, quote._id);
    return { identity: reference, receipt: { amount: proof.totalAmount, currency: proof.currency, reference, transactionId: reference, channel: 'bank_transfer', paidAt: new Date() } };
  });
  const mail = require('../services/email.service');
  const send = t.mock.method(mail, 'sendEmail', async () => ({ success: true, messageId: 'provider-id' }));

  const makeClaim = (reference, amount, installment) => {
    quote.business.activeCharge = { reference, amount, installment };
    return { provider: 'korapay', account: 'platform', quotation: quote._id, user: actorId, reference, amount, state: 'ready' };
  };
  const deposit = makeClaim('deposit', 300, 'deposit');
  await payments.settle(deposit);
  assert.equal(savedOrder.paymentStatus, 'pending');
  assert.deepEqual(updates, ['partially_paid']);
  assert.equal(send.mock.callCount(), 1);
  assert.match(send.mock.calls[0].arguments[0].text, /received 300 NGN/);
  assert.match(send.mock.calls[0].arguments[0].text, /outstanding balance is 2000 NGN/i);
  const orderId = savedOrder._id;
  const balance = makeClaim('balance', 2000, 'balance');
  await payments.settle(balance);
  assert.deepEqual(updates, ['partially_paid', 'payment_confirmed']);
  assert.equal(savedOrder._id, orderId);
  assert.equal(savedOrder.paymentStatus, 'paid');
  assert.equal(savedOrder.businessPaymentReceipts.length, 2);
  assert.equal(send.mock.callCount(), 2);
  assert.match(send.mock.calls[1].arguments[0].subject, /order .* is on the way/);
  assert.match(send.mock.calls[1].arguments[0].to, /buyer@example\.com/);
  await payments.settle({ ...balance, state: 'allocated' }); // replay sends nothing
  assert.equal(send.mock.callCount(), 2);
  await assert.rejects(payments.settle({ ...balance, quotation: 'business-other' }, quote._id), /not found/i);
  assert.equal(verified.mock.callCount(), 2);
});

test('staff payment links report settled claims instead of double-charging', async (t) => {
  const mongoose = require('mongoose');
  const Claim = require('../models/MarketplacePaymentClaim');
  const { paymentLink } = require('../services/businessCommercePayments');
  const quote = {
    _id: 'business-77e7f024-b730-4c59-a351-a8694fb18ce3', total: 2300,
    customer: { email: 'buyer@example.com' },
    business: { organization: new mongoose.Types.ObjectId(), request: new mongoose.Types.ObjectId(), status: 'awaiting_payment',
      activeCharge: { reference: 'dhm-paid', amount: 2300, installment: 'balance' } },
  };
  t.mock.method(Claim, 'findById', () => ({ lean: async () => ({ state: 'allocated', reference: 'dhm-paid', amount: 2300 }) }));
  assert.deepEqual(await paymentLink(quote, { _id: new mongoose.Types.ObjectId() }), { paid: true, reference: 'dhm-paid', amount: 2300, currency: 'NGN' });
});

test('fulfilment steps email the business without touching non-fulfilment statuses', async (t) => {
  const mongoose = require('mongoose');
  const BusinessAccount = require('../models/BusinessAccount');
  const mail = require('../services/email.service');
  const { notifyFulfilment } = require('../services/businessCommercePayments');
  const chain = result => ({ select: () => ({ lean: async () => result }) });
  const account = { email: 'buyer@example.com', registeredName: 'DrinksHub' };
  t.mock.method(BusinessAccount, 'findOne', () => chain(account));
  const send = t.mock.method(mail, 'sendEmail', async () => ({ success: true, messageId: 'provider-id' }));
  const request = { _id: 'request-1', organization: new mongoose.Types.ObjectId(), acceptedQuote: 'business-77e7f024-b730-4c59-a351-a8694fb18ce3' };

  await notifyFulfilment(request, 'under_review'); // not a fulfilment step
  assert.equal(send.mock.callCount(), 0);

  await notifyFulfilment(request, 'out_for_delivery');
  assert.equal(send.mock.callCount(), 1);
  assert.equal(send.mock.calls[0].arguments[0].to, account.email);
  assert.match(send.mock.calls[0].arguments[0].subject, /out for delivery/i);
  assert.match(send.mock.calls[0].arguments[0].html, /Out for Delivery/);

  await notifyFulfilment(request, 'delivered');
  assert.equal(send.mock.callCount(), 2);
  assert.match(send.mock.calls[1].arguments[0].subject, /Delivered — order DHB-/);
});

test('staff record out-of-band payments like settled claims', async (t) => {
  const mongoose = require('mongoose');
  const Quote = require('../models/WhatsAppQuotation');
  const Order = require('../models/Order');
  const BusinessRequest = require('../models/BusinessRequest');
  const Audit = require('../models/AuditLog');
  const mail = require('../services/email.service');
  const { recordPayment } = require('../services/businessCommercePayments');
  const orgId = new mongoose.Types.ObjectId();
  const actor = { _id: new mongoose.Types.ObjectId(), role: 'admin' };
  const quote = {
    _id: 'business-77e7f024-b730-4c59-a351-a8694fb18ce3', subtotal: 2300, total: 2300, shippingFee: 0,
    customer: { email: 'buyer@example.com' },
    lines: [{ requestItem: new mongoose.Types.ObjectId(), productName: 'Custom case', quantity: 1, unitPrice: 2300 }],
    business: { organization: orgId, request: new mongoose.Types.ObjectId(), status: 'accepted', receipts: [] },
  };
  const queried = value => {
    const chain = { session: () => chain, lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
    return chain;
  };
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Quote, 'findOne', () => queried(quote));
  let savedOrder;
  t.mock.method(Order, 'findOne', () => queried(savedOrder));
  t.mock.method(Order.prototype, 'save', async function () {
    await this.validate();
    assert.equal(this.$locals.deferAccounting, true);
    savedOrder = this;
    return this;
  });
  const updates = [];
  t.mock.method(BusinessRequest, 'updateOne', async (filter, change) => {
    updates.push(change.$set.status);
    return { modifiedCount: 1 };
  });
  const quoteUpdate = t.mock.method(Quote, 'updateOne', async () => ({ modifiedCount: 1 }));
  const audit = t.mock.method(Audit, 'create', async () => [{}]);
  const send = t.mock.method(mail, 'sendEmail', async () => ({ success: true, messageId: 'provider-id' }));

  await assert.rejects(recordPayment(quote, actor, { amount: 9900, channel: 'cash' }), /outstanding balance is 23/i);
  await assert.rejects(recordPayment(quote, actor, { amount: 500, channel: 'crypto' }), /Choose how/);

  const partial = await recordPayment(quote, actor, { amount: 300, channel: 'cash', note: 'Cash on visit' });
  assert.equal(partial.paid, false);
  assert.equal(savedOrder.paymentStatus, 'pending');
  assert.deepEqual(updates, ['partially_paid']);
  assert.equal(audit.mock.calls[0].arguments[0][0].action, 'business_payment_recorded');

  quote.business.status = 'partially_paid';
  quote.business.receipts.push({ amount: 300, currency: 'NGN', reference: 'manual-1', transactionId: 'manual-1', channel: 'cash', paidAt: new Date() });
  quote.business.order = savedOrder._id;
  const full = await recordPayment(quote, actor, { amount: 2000, channel: 'bank_transfer', reference: 'TRF-8891' });
  assert.equal(full.paid, true);
  assert.equal(savedOrder.paymentStatus, 'paid');
  assert.equal(savedOrder.paymentReference, 'TRF-8891');
  assert.equal(savedOrder.businessPaymentReceipts.length, 2);
  assert.deepEqual(updates, ['partially_paid', 'payment_confirmed']);
  assert.equal(send.mock.callCount(), 2);
  assert.match(send.mock.calls[1].arguments[0].subject, /on the way/);
  assert.equal(quoteUpdate.mock.calls[1].arguments[1].$unset['business.activeCharge'], 1);
});

test('wallet payment settles the full balance through the shared settlement', async (t) => {
  const mongoose = require('mongoose');
  const Quote = require('../models/WhatsAppQuotation');
  const Order = require('../models/Order');
  const BusinessRequest = require('../models/BusinessRequest');
  const Audit = require('../models/AuditLog');
  const mail = require('../services/email.service');
  const checkoutDebit = require('../services/checkoutDebit');
  const { payFromWallet } = require('../services/businessCommercePayments');
  const actor = { _id: new mongoose.Types.ObjectId(), role: 'customer' };
  const quote = {
    _id: 'business-77e7f024-b730-4c59-a351-a8694fb18ce3', subtotal: 2300, total: 2300.32, shippingFee: 0,
    customer: { email: 'buyer@example.com' },
    lines: [{ requestItem: new mongoose.Types.ObjectId(), productName: 'Custom case', quantity: 1, unitPrice: 2300.32 }],
    business: { organization: new mongoose.Types.ObjectId(), request: new mongoose.Types.ObjectId(), status: 'accepted', receipts: [] },
  };
  const queried = value => {
    const chain = { session: () => chain, lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) };
    return chain;
  };
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Quote, 'findOne', () => queried(quote));
  let savedOrder;
  t.mock.method(Order, 'findOne', () => queried(savedOrder));
  t.mock.method(Order.prototype, 'save', async function () { savedOrder = this; return this; });
  const updates = [];
  t.mock.method(BusinessRequest, 'updateOne', async (filter, change) => { updates.push(change.$set.status); return { modifiedCount: 1 }; });
  t.mock.method(Quote, 'updateOne', async () => ({ modifiedCount: 1 }));
  const audit = t.mock.method(Audit, 'create', async () => [{}]);
  const send = t.mock.method(mail, 'sendEmail', async () => ({ success: true, messageId: 'provider-id' }));
  const debit = t.mock.method(checkoutDebit, 'pay', async (method, user, n) => {
    assert.equal(method, 'wallet');
    assert.equal(n, 2301); // whole-naira debit: balance rounded up
    return { transactionId: 'wallet-tx-1', balance: 0 };
  });

  const result = await payFromWallet(quote, actor);
  assert.equal(result.paid, true);
  assert.equal(savedOrder.paymentStatus, 'paid');
  assert.deepEqual(updates, ['payment_confirmed']);
  assert.equal(send.mock.callCount(), 1); // buyer notified
  assert.equal(audit.mock.callCount(), 0); // customer self-service — ledger is the record
  assert.match(send.mock.calls[0].arguments[0].subject, /on the way/);

  // An already-paid quotation cannot be charged again from the wallet.
  quote.business.status = 'paid';
  await assert.rejects(payFromWallet(quote, actor), /Accept this quotation before starting payment/);
});

test('a gateway-rejected quotation charge heals itself on the customer retry', async (t) => {
  const trust = require('../services/marketplacePaymentTrust');
  const paymentService = require('../services/payment.service');
  const actor = { _id: '507f1f77bcf86cd799439011' };
  const requestKey = 'business-quotation:x:0:balance:1';
  const reference = trust.checkoutReference('korapay', actor, requestKey);
  const prior = {
    _id: `korapay:platform:${reference}`, provider: 'korapay', reference, user: actor._id,
    amount: 2300, currency: 'NGN', state: 'uncertain', issue: 'Gateway rejected initialization',
    quotation: 'business-f7c0fcc6-acc7-4dc5-baaf-941eaa0bdc6f', updatedAt: new Date(),
  };
  const Claim = require('../models/MarketplacePaymentClaim');
  const Funding = require('../models/CheckoutDebit');
  // Gateway confirms the rejected attempt never created a charge…
  const verify = t.mock.method(paymentService, 'verifyKorapayCharge', async () => {
    const error = new Error('not found'); error.code = 'KORAPAY_CHARGE_NOT_FOUND'; throw error;
  });
  // …so the retry resets the claim to initializing and creates a fresh charge.
  const claimed = t.mock.method(Claim, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(Claim, 'findById', () => ({ lean: async () => prior }));
  t.mock.method(Funding, 'findById', () => ({ lean: async () => null }));
  t.mock.method(Funding, 'create', async () => ({}));
  const create = t.mock.method(paymentService, 'createKorapayCharge', async () => ({
    success: true, authorizationUrl: `https://checkout.korapay.com/${reference}`, reference,
  }));
  const result = await trust.initialize('korapay', actor, 2300, 'NGN', 'buyer@example.com',
    { customerName: 'DrinksHub' }, requestKey, { quotationId: prior.quotation });
  assert.match(result.authorizationUrl, /checkout\.korapay\.com/);
  assert.equal(verify.mock.callCount(), 1);
  assert.equal(claimed.mock.callCount(), 2); // reset to initializing, then marked ready
  assert.equal(create.mock.callCount(), 1);
});

test('business quotes enforce verified source quantities and keep internal offers out of the customer projection', () => {
  const { checkSourcing } = require('../services/businessCommercePricing');
  const { view } = require('../services/businessCommerceQuotes');
  const quote = calculateQuote(request, body);
  const sourcing = [{ itemId: 'one', status: 'partial', quotes: [{ allocatedQuantity: 3, verifiedAt: new Date(), unitCost: 850 }],
    pricing: { allocatedQuantity: 3, landedCost: 2550 }, minimumMarginPercent: 15 }];
  assert.throws(() => checkSourcing(quote.lines, sourcing, 'reason', 'admin'), /margin override/i);
  checkSourcing(quote.lines, sourcing, 'reason', 'super_admin');
  assert.throws(() => checkSourcing(quote.lines, [{ ...sourcing[0], quotes: [{ allocatedQuantity: 3 }] }], '', 'super_admin'), /supplier allocation/i);
  const projected = view({ ...quote, business: { ...quote, receipts: [], sourcing, pricingOverrideReason: 'reason' } });
  assert.equal(projected.business, undefined);
  assert.equal(projected.sourcing, undefined);
  assert.equal(projected.pricingOverrideReason, undefined);
});

test('fulfilment updates the linked paid order within the request transaction', async (t) => {
  const Order = require('../models/Order');
  const { syncFulfillmentOrder } = require('../services/businessCommercePayments');
  const request = { _id: 'request', organization: 'org', acceptedQuote: 'quote' };
  const session = { inTransaction: () => true };
  const write = t.mock.method(Order, 'updateOne', async () => ({ matchedCount: 1 }));
  await assert.rejects(syncFulfillmentOrder(request, 'out_for_delivery'), /requires a database transaction/i);
  assert.equal(write.mock.callCount(), 0);
  await syncFulfillmentOrder(request, 'out_for_delivery', session);
  const [filter, update, options] = write.mock.calls[0].arguments;
  assert.deepEqual([filter.businessRequest, filter.businessOrganization, filter.businessQuote, filter.paymentStatus],
    ['request', 'org', 'quote', 'paid']);
  assert.equal(update.$set.status, 'shipped');
  assert.ok(update.$set.shippedAt instanceof Date);
  assert.equal(options.session, session);
});

test('a sourced catalogue substitute must quote the selected size', () => {
  const { checkSourcing } = require('../services/businessCommercePricing');
  const lines = [{
    requestItem: 'one', productName: 'Original Whisky', quantity: 1, unitPrice: 150, discountAmount: 0,
    substitution: { productName: 'Replacement Whisky', sizeName: '1L' },
  }];
  const sourced = [{
    itemId: 'one', status: 'available', pricing: { allocatedQuantity: 1, landedCost: 100 },
    quotes: [{ allocatedQuantity: 1, verifiedAt: new Date(), alternativeName: 'Replacement Whisky', alternativeSizeName: '1L' }],
  }];
  assert.doesNotThrow(() => checkSourcing(lines, sourced, '', 'admin'));
  assert.throws(() => checkSourcing([
    { ...lines[0], substitution: { ...lines[0].substitution, sizeName: '70cl' } },
  ], sourced, '', 'admin'), /matching supplier allocations/i);
});
