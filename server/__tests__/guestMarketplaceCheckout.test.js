'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const Claim = require('../models/MarketplacePaymentClaim');
const trust = require('../services/marketplacePaymentTrust');
const reads = require('../services/marketplacePaymentReads');

test('guest Korapay claims are restricted to the original checkout attempt', async (t) => {
  t.mock.method(Claim, 'findById', () => ({ lean: async () => claim }));
  const { checkoutActor } = require('../services/marketplaceCheckoutActor');
  const request = (key, user) => ({ user, get: () => key });
  const key = randomUUID();
  const actor = checkoutActor(request(key), 'korapay');
  const claim = { guestCheckout: actor.guestCheckout, state: 'allocated', receipt: {} };
  assert.equal(actor._id, undefined);
  assert.notEqual(actor.guestCheckout, key);
  await new Claim({ ...claim, provider: 'korapay', reference: 'ref', amount: 2500, currency: 'NGN' }).validate();
  assert.equal(checkoutActor(request('weak-key'), 'korapay'), undefined);
  assert.equal(checkoutActor(request(key), 'wallet'), undefined);
  const shopper = { _id: '507f1f77bcf86cd799439011' };
  assert.equal(checkoutActor(request(key, shopper), 'korapay'), shopper);
  assert.equal(await reads.authorize('korapay', 'ref', actor), claim);
  await assert.rejects(reads.authorize('korapay', 'ref', checkoutActor(request(randomUUID()), 'korapay')), /Payment not found/);
  await assert.rejects(reads.authorize('korapay', 'ref', shopper), /Payment not found/);
  assert.equal((await trust.evidence({ method: 'korapay', reference: 'ref' }, actor, {})).claim, claim);
  await assert.rejects(trust.evidence({ method: 'wallet', reference: 'ref' }, actor, {}), /Verified payment receipt/);
});

test('guest checkout initializes and verifies a Korapay charge without a User', async (t) => {
  const payments = require('../services/payment.service');
  const controller = require('../controllers/payment.controller');
  const recovery = require('../services/marketCheckoutRecovery');
  const { checkoutActor } = require('../services/marketplaceCheckoutActor');
  const requestKey = randomUUID();
  const body = { amount: 2500, email: 'buyer@example.test', metadata: { customerName: 'Guest Buyer', customerPhone: '08012345678' } };
  const requestHeaders = { 'Idempotency-Key': requestKey, Origin: 'https://drinksharbour.com' };
  const req = { body, get: name => requestHeaders[name] };
  const actor = checkoutActor(req, 'korapay');
  const receipts = new Map();
  t.mock.method(require('../services/marketCommitment'), 'collectionSnapshot', async () => undefined);
  t.mock.method(Claim, 'findById', id => ({ lean: async () => receipts.get(id) }));
  t.mock.method(Claim, 'create', async values => {
    const row = new Claim(values);
    await row.validate();
    receipts.set(row._id, row);
    return row;
  });
  t.mock.method(Claim, 'updateOne', async ({ _id, state }, { $set, $unset }) => {
    const row = receipts.get(_id);
    if (row.state !== state) return { modifiedCount: 0 };
    row.set($set);
    for (const field of Object.keys($unset || {})) row.set(field, undefined);
    return { modifiedCount: 1 };
  });
  let rejectInitialization = true;
  let rejectedReference;
  let chargeMetadata;
  const start = t.mock.method(require('axios'), 'post', async (_, { amount, customer, metadata, reference, redirect_url }) => {
    if (rejectInitialization) {
      rejectedReference = reference;
      throw Object.assign(new Error('Request failed with status code 400'), { response: { status: 400, data: {
        error: 'validation_error', data: { metadata: { message: 'metadata must have less than or equal to 5 keys' } },
      } } });
    }
    assert.equal(amount, 2500);
    assert.deepEqual(customer, { email: body.email, name: 'Guest Buyer' });
    assert.ok(Object.keys(metadata).length <= 5, 'Kora accepts at most five metadata keys');
    assert.deepEqual(metadata, { kind: 'marketplace_order', userId: 'guest', paymentAccount: 'platform', reference });
    chargeMetadata = metadata;
    assert.equal(redirect_url, 'https://drinksharbour.com/payment/verify');
    return { data: { status: true, data: { reference, checkout_url: 'https://pay.example.test/checkout' } } };
  });

  let response;
  const res = { status: () => res, json: value => { response = value; } };
  const next = error => { throw error; };
  await assert.rejects(controller.initializeKorapayPayment(req, res, next), /metadata must have less than or equal to 5 keys/);
  const lookup = t.mock.method(require('axios'), 'get', async () => ({
    status: 200, data: { status: true, data: { status: 'pending' } },
  }));
  rejectInitialization = false;
  await assert.rejects(controller.initializeKorapayPayment(req, res, next), /previous payment attempt is being checked/);
  assert.equal(start.mock.callCount(), 1);
  lookup.mock.mockImplementation(async () => ({ status: 200, data: { status: false, message: 'Charge not found' } }));
  await controller.initializeKorapayPayment(req, res, next);
  const { reference } = response.data;
  assert.match(reference, /^dhm-[a-f0-9]{46}$/);
  assert.equal(reference, rejectedReference);
  assert.equal(receipts.get(`korapay:platform:${reference}`).user, undefined);
  await controller.initializeKorapayPayment(req, res, next);
  assert.equal(response.data.reference, reference);
  assert.equal(start.mock.callCount(), 2);

  t.mock.method(payments, 'verifyKorapayCharge', async ref => ({
    success: true,
    data: { reference: ref, amount: 2500, currency: 'NGN', metadata: chargeMetadata },
  }));
  await controller.verifyKorapayPayment({ ...req, params: { reference } }, res, next);
  assert.deepEqual(response.data, { reference, amount: 2500, currency: 'NGN' });
  const details = { method: 'korapay', reference };
  await assert.rejects(trust.evidence(details, actor, { totalAmount: 2400, currency: 'NGN' }), /amount or currency/);
  const proof = await trust.evidence(details, actor, { totalAmount: 2500, currency: 'NGN' });
  assert.equal(proof.receipt.reference, reference);

  const order = { _id: '507f1f77bcf86cd799439011', user: null };
  const orderBody = { paymentDetails: details };
  const originalRequest = { requestFingerprint: recovery.requestFingerprint(orderBody), order: order._id };
  t.mock.method(require('../models/OrderCheckoutRequest'), 'findById', id => ({
    lean: async () => id === require('node:crypto').createHash('sha256').update(`${actor.guestCheckout}:${requestKey}`).digest('hex')
      ? originalRequest : null,
  }));
  t.mock.method(require('../models/MarketplacePaymentClaim'), 'findOne', () => ({ lean: async () => null }));
  t.mock.method(require('../models/Order'), 'findOne', filter => {
    assert.deepEqual(filter, { _id: order._id, user: null });
    return order;
  });
  assert.equal(await recovery.recover({ ...req, body: orderBody }), order);
  assert.equal(await recovery.recover({ body: orderBody, get: () => randomUUID() }), null);
});
