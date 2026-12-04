'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const controller = require('../controllers/whatsappQuotation.controller');
const Quotation = require('../models/WhatsAppQuotation');

const id = '5b216593-860d-4f65-a272-0671aca4fd30';
const actor = '507f1f77bcf86cd799439011';
const response = () => ({ status() { return this; }, set(name, value) { this[name] = value; }, json(body) { this.body = body; } });
const fail = error => { throw error; };

test('saves quotation snapshots independently with validated totals', async t => {
  const query = t.mock.method(Quotation, 'findOneAndUpdate', (filter, update) => ({
    select() { return this; },
    lean() { return new Quotation({ ...filter, ...update.$setOnInsert }).toObject(); },
  }));
  const req = { params: { id }, user: { _id: actor }, body: {
    subtotal: 1, total: 1, customer: { fullName: ' Ada Okafor ', ignored: 'value' }, shippingFee: 0,
    lines: [
      { lineType: 'section', productName: 'Drinks' },
      { lineType: 'product', productName: 'Woodford Reserve', quantity: 2, unitPrice: 29000.01 },
    ],
  } };
  const res = response();
  await controller.save(req, res, fail);
  const { quote } = res.body.data;
  assert.equal(quote.subtotal, 58000.02);
  assert.equal(quote.total, 58000.02);
  assert.equal(quote.shippingFee, 0);
  assert.deepEqual(quote.customer, { fullName: 'Ada Okafor', email: '', phone: '', addressLine1: '', city: '', state: '', country: '' });
  assert.deepEqual(query.mock.calls[0].arguments[0], { _id: id, createdBy: actor });

  req.body.lines[1].quantity = 1.5;
  await assert.rejects(controller.save(req, response(), fail), { statusCode: 400 });
  assert.equal(query.mock.callCount(), 1);
});

test('saves a quotation linked to a marketplace customer without email or phone', async t => {
  const User = require('../models/User');
  const selected = '507f1f77bcf86cd799439012';
  const find = t.mock.method(User, 'findOne', async () => ({ _id: selected, email: 'buyer@example.com' }));
  t.mock.method(Quotation, 'findOneAndUpdate', (filter, update) => ({
    select() { return this; },
    lean() { return new Quotation({ ...filter, ...update.$setOnInsert }).toObject(); },
  }));
  const req = { params: { id }, user: { _id: actor }, body: {
    customerId: selected, customer: { fullName: 'Ada Okafor' }, shippingFee: null,
    lines: [{ lineType: 'product', productName: 'Woodford Reserve', quantity: 1, unitPrice: 29000 }],
  } };
  const res = response();
  await controller.save(req, res, fail);
  assert.equal(String(res.body.data.quote.customerAccount), selected);
  assert.equal(res.body.data.quote.customer.email, '');
  assert.equal(res.body.data.quote.customer.phone, '');
  assert.deepEqual(find.mock.calls[0].arguments[0], {
    _id: selected, role: 'customer', tenant: null, status: { $nin: ['suspended', 'deleted', 'inactive'] },
  });
  req.body.customer.email = 'different@example.com';
  await assert.rejects(controller.save(req, response(), fail), { statusCode: 400 });
});

test('loads a single quotation for editing and reports an existing payment lock', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  t.mock.method(Quotation, 'findById', key => ({
    select(projection) { assert.equal(projection, '-createdBy -__v'); return this; },
    lean: async () => ({ _id: key, revision: 2 }),
  }));
  t.mock.method(Claim, 'exists', async filter => {
    assert.deepEqual(filter, { quotation: id });
    return { _id: 'existing-payment' };
  });
  const res = response();
  await controller.get({ params: { id } }, res, fail);
  assert.deepEqual(res.body.data.quote, { _id: id, revision: 2, paymentLocked: true });
  assert.equal(res['Cache-Control'], 'private, no-store');
});

test('edits the same quotation with server totals and rejects stale or locked edits', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  let current = { _id: id, createdBy: actor, createdAt: new Date(), total: 29000 };
  let hasCharge = false;
  t.mock.method(Claim, 'exists', async () => hasCharge);
  t.mock.method(Quotation, 'findById', () => ({ lean: async () => current }));
  const update = t.mock.method(Quotation, 'findOneAndUpdate', (filter, changes) => ({
    select() { return this; },
    lean() {
      assert.equal(filter._id, id);
      assert.deepEqual(filter.paymentLocked, { $ne: true });
      current = { ...current, ...changes.$set, revision: (current.revision ?? 0) + changes.$inc.revision };
      return current;
    },
  }));
  const req = { params: { id }, user: { _id: actor }, body: {
    revision: 0, total: 1, shippingFee: 500,
    customer: { fullName: 'Ada', email: '', phone: '' },
    lines: [{ lineType: 'product', productName: 'Woodford Reserve', quantity: 2, unitPrice: 29000, subProductId: actor }],
    delivery: { zipCode: '900001', pin: { lat: 9.04, lon: 7.45 } },
  } };
  const res = response();
  await controller.update(req, res, fail);
  assert.equal(res.body.data.quote._id, id);
  assert.equal(res.body.data.quote.total, 58500);
  assert.equal(res.body.data.quote.revision, 1);
  assert.equal(res.body.data.quote.customer.email, '');
  assert.equal(res.body.data.quote.lines[0].subProductId, actor);
  assert.deepEqual(res.body.data.quote.delivery, { zipCode: '900001', pin: { lat: 9.04, lon: 7.45 } });
  await assert.rejects(controller.update(req, response(), fail), { statusCode: 409 });
  req.body.revision = 1;
  hasCharge = true;
  await assert.rejects(controller.update(req, response(), fail), { statusCode: 409 });
  hasCharge = false;
  current = { ...current, customerAccount: actor };
  req.body.customer.email = 'different@example.com';
  await assert.rejects(controller.update(req, response(), fail), { statusCode: 409 });
  assert.equal(update.mock.callCount(), 1);
});

test('a KoraPay charge uses the saved quotation total and settles only against the quotation', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  const Funding = require('../models/CheckoutDebit');
  const payment = require('../services/payment.service');
  const trust = require('../services/marketplacePaymentTrust');
  const svc = require('../services/whatsappQuotationPayment');
  const { settle } = require('../services/marketplaceWebhook');
  let claim;
  let metadata;
  let lockMatches = 0;
  t.mock.method(Quotation, 'updateOne', async (filter, update) => {
    assert.deepEqual(filter, { _id: id, revision: { $in: [0, null] } });
    assert.deepEqual(update, { $set: { paymentLocked: true } });
    return { matchedCount: lockMatches };
  });
  t.mock.method(Quotation, 'findById', key => {
    assert.equal(key, id);
    return { lean: async () => ({ _id: id, createdBy: actor, total: 72500, subtotal: 67000,
      customer: { email: 'buyer@example.com', fullName: 'Ada' } }) };
  });
  t.mock.method(Funding, 'findById', () => ({ lean: async () => null }));
  t.mock.method(Funding, 'create', async () => ({}));
  t.mock.method(Claim, 'findById', key => ({ lean: async () => claim?._id === key ? claim : null }));
  t.mock.method(Claim, 'create', async row => { claim = new Claim(row).toObject(); return claim; });
  t.mock.method(Claim, 'updateOne', async (filter, update) => {
    assert.equal(filter._id, claim._id);
    Object.assign(claim, update.$set);
    return { modifiedCount: 1 };
  });
  const charge = t.mock.method(payment, 'createKorapayCharge', async (amount, email, trusted, options) => {
    assert.equal(amount, 72500);
    assert.equal(email, 'buyer@example.com');
    assert.equal(trusted.quotationId, id);
    assert.equal(options.stayOnCheckout, true);
    metadata = trusted;
    return { authorizationUrl: 'https://checkout.korapay.com/example/pay', reference: options.reference };
  });

  await assert.rejects(svc.generate(id), /quotation changed/);
  assert.equal(charge.mock.callCount(), 0);
  lockMatches = 1;
  const generated = await svc.generate(id);
  assert.equal(generated.amount, 72500);
  assert.equal(generated.authorizationUrl, 'https://checkout.korapay.com/example/pay');
  assert.deepEqual(await svc.generate(id), generated);
  assert.equal(charge.mock.callCount(), 1);

  const details = { method: 'korapay', reference: generated.reference };
  await assert.rejects(trust.evidence(details, { _id: actor }, { totalAmount: 72500, currency: 'NGN' }), { statusCode: 404 });

  let actualAmount = 67000;
  t.mock.method(payment, 'verifyKorapayCharge', async reference => ({
    success: true, data: { reference, amount: actualAmount, currency: 'NGN', metadata },
  }));
  await assert.rejects(settle('korapay', generated.reference), /evidence does not match/);
  assert.equal(claim.state, 'ready');

  actualAmount = 72500;
  await settle('korapay', generated.reference);
  assert.equal(claim.state, 'allocated');
  assert.equal(claim.receipt.amount, 72500);
  assert.deepEqual(await svc.generate(id), { paid: true, reference: generated.reference, amount: 72500, currency: 'NGN' });
});

test('a rejected legacy quotation charge can be retried with a short reference only after KoraPay confirms it is missing', async t => {
  const crypto = require('node:crypto');
  const Claim = require('../models/MarketplacePaymentClaim');
  const Funding = require('../models/CheckoutDebit');
  const payments = require('../services/payment.service');
  const svc = require('../services/whatsappQuotationPayment');
  const requestKey = `wa-quotation-${id}`;
  const longReference = 'dhm-' + crypto.createHash('sha256').update(`${actor}:korapay:${requestKey}`).digest('hex');
  const failed = new Claim({ _id: `korapay:platform:${longReference}`, provider: 'korapay', reference: longReference,
    quotation: id, user: actor, amount: 72500, currency: 'NGN', state: 'uncertain' }).toObject();
  const records = new Map([[failed._id, failed]]);
  t.mock.method(Quotation, 'findById', () => ({ lean: async () => ({
    _id: id, createdBy: actor, total: 72500, customer: { email: 'buyer@example.com' },
  }) }));
  t.mock.method(Funding, 'findById', () => ({ lean: async () => ({ method: 'korapay', reference: longReference }) }));
  t.mock.method(Claim, 'findById', key => ({ lean: async () => records.get(key) }));
  t.mock.method(Claim, 'create', async row => {
    records.set(row._id, new Claim(row).toObject());
    return records.get(row._id);
  });
  t.mock.method(Claim, 'updateOne', async (filter, update) => Object.assign(records.get(filter._id), update.$set));

  let missing = false;
  t.mock.method(payments, 'verifyKorapayCharge', async reference => {
    assert.equal(reference, longReference);
    throw Object.assign(new Error('Lookup failed'), { code: missing ? 'KORAPAY_CHARGE_NOT_FOUND' : 'ETIMEDOUT' });
  });
  const charge = t.mock.method(payments, 'createKorapayCharge', async (amount, email, metadata, options) => {
    assert.equal(amount, 72500);
    assert.equal(options.reference.length, 50);
    assert.equal(metadata.reference, options.reference);
    return { reference: options.reference, authorizationUrl: 'https://checkout.korapay.com/short/pay' };
  });

  await assert.rejects(svc.generate(id), /previous payment attempt is being checked/);
  assert.equal(charge.mock.callCount(), 0);
  missing = true;
  const result = await svc.generate(id);
  assert.equal(result.reference.length, 50);
  assert.deepEqual(await svc.generate(id), result);
  assert.equal(charge.mock.callCount(), 1);
  assert.equal(records.get(failed._id).state, 'uncertain');
});
