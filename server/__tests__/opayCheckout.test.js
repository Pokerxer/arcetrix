'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac, randomUUID } = require('node:crypto');

test('OPay uses kobo, signs the status request and verifies the original payment', async t => {
  const opay = require('../services/opayCashier');
  const env = { OPAY_MERCHANT_ID: 'merchant', OPAY_PUBLIC_KEY: 'public', OPAY_PRIVATE_KEY: 'test-secret',
    OPAY_CALLBACK_URL: 'https://api.example.test/api/payments/webhooks/opay' };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  t.mock.method(global, 'fetch', async (url, request) => {
    assert.match(url, /^https:\/\/(testapi|liveapi)\.opaycheckout\.com\//);
    const body = JSON.parse(request.body);
    assert.equal(request.headers.MerchantId, 'merchant');
    if (url.endsWith('/create')) {
      assert.equal(request.headers.Authorization, 'Bearer public');
      assert.deepEqual(body.amount, { total: 250050, currency: 'NGN' });
      assert.equal(new URL(body.returnUrl).searchParams.get('reference'), 'dhm-test');
      assert.equal(body.cancelUrl, body.returnUrl);
      return Response.json({ code: '00000', data: { reference: body.reference, orderNo: 'op-1', amount: body.amount,
        cashierUrl: 'https://sandboxcashier.opaycheckout.com/checkout' } });
    }
    assert.equal(request.body, '{"country":"NG","reference":"dhm-test"}');
    assert.equal(request.headers.Authorization, 'Bearer ' + createHmac('sha512', 'test-secret').update(request.body).digest('hex'));
    return Response.json({ code: '00000', data: { reference: body.reference, orderNo: 'op-1', status: 'SUCCESS',
      amount: { total: 250050, currency: 'NGN' } } });
  });
  const started = await opay.createCharge(2500.5, 'buyer@example.test', {}, { reference: 'dhm-test', callbackUrl: 'https://drinksharbour.com/payment/verify' });
  const claim = { reference: started.reference, amount: 2500.5, currency: 'NGN', initialization: started };
  const result = await opay.verifyCharge(claim);
  assert.equal(result.data.amount, 2500.5);
  assert.equal(result.data.transactionId, 'op-1');
  await assert.rejects(opay.verifyCharge({ ...claim, amount: 2501 }), /does not match/);
  await assert.rejects(opay.verifyCharge({ ...claim, initialization: { orderNo: 'wrong' } }), /does not match/);
});

test('OPay callback signature covers the payment fields', () => {
  const { validCallback } = require('../services/opayCashier');
  const payload = { amount: '400', currency: 'NGN', reference: 'ref', refunded: false,
    status: 'SUCCESS', timestamp: '2022-05-07T06:20:46Z', token: 'op-1', transactionId: 'op-1' };
  const serialized = '{Amount:"400",Currency:"NGN",Reference:"ref",Refunded:f,Status:"SUCCESS",Timestamp:"2022-05-07T06:20:46Z",Token:"op-1",TransactionID:"op-1"}';
  const sha512 = createHmac('sha3-512', 'test-secret').update(serialized).digest('hex');
  assert.equal(validCallback({ payload, sha512 }, 'test-secret'), true);
  assert.equal(validCallback({ payload: { ...payload, amount: '500' }, sha512 }, 'test-secret'), false);
});

test('OPay guest claim uses the original checkout key', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  const { checkoutActor } = require('../services/marketplaceCheckoutActor');
  const { authorize } = require('../services/marketplacePaymentReads');
  const actor = checkoutActor({ get: () => randomUUID() }, 'opay');
  assert.ok(actor?.guestCheckout);
  const claim = { guestCheckout: actor.guestCheckout };
  t.mock.method(Claim, 'findById', () => ({ lean: async () => claim }));
  assert.equal(await authorize('opay', 'ref', actor), claim);
  await assert.rejects(authorize('opay', 'ref', checkoutActor({ get: () => randomUUID() }, 'opay')), /Payment not found/);
});

test('OPay uses claim ownership and the authenticated status response for order evidence', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  const trust = require('../services/marketplacePaymentTrust');
  const { checkoutActor } = require('../services/marketplaceCheckoutActor');
  const { verify } = require('../controllers/opayCheckout.controller');
  const makeRequest = key => ({ params: { reference: 'dhm-opay' }, get: () => key });
  const req = makeRequest(randomUUID());
  const actor = checkoutActor(req, 'opay');
  const claim = { _id: 'opay:platform:dhm-opay', reference: 'dhm-opay', provider: 'opay', account: 'platform',
    guestCheckout: actor.guestCheckout, state: 'ready', amount: 12.5, currency: 'NGN', expiresAt: new Date(Date.now() + 60000) };
  t.mock.method(Claim, 'findById', id => ({ lean: async () => id === claim._id ? claim : null }));
  const gateway = t.mock.method(require('../services/opayCashier'), 'verifyCharge', async () => ({
    success: false, retryCheckout: false, message: 'Payment is pending',
  }));
  const res = { status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
  const next = error => { throw error; };
  await assert.rejects(verify(makeRequest(randomUUID()), res, next), /Payment not found/);
  assert.equal(gateway.mock.callCount(), 0);
  await verify(req, res, next);
  assert.equal(res.code, 409);
  assert.equal(res.value.retryCheckout, false);
  const payment = { method: 'opay', reference: claim.reference };
  const order = { totalAmount: 12.5, currency: 'NGN' };
  await assert.rejects(trust.evidence(payment, actor, order), /does not match checkout/);

  gateway.mock.mockImplementation(async () => ({ success: true,
    data: { reference: claim.reference, transactionId: 'op-provider-id', currency: 'NGN', amount: 12.5 } }));
  const evidence = await trust.evidence(payment, actor, order);
  assert.equal(evidence.receipt.transactionId, 'op-provider-id');
  await assert.rejects(trust.evidence(payment, actor, { ...order, totalAmount: 13 }), /does not match order/);
});

test('switching to OPay only releases a definitively unpaid Korapay attempt', async t => {
  const Funding = require('../models/CheckoutDebit');
  const Claim = require('../models/MarketplacePaymentClaim');
  const trust = require('../services/marketplacePaymentTrust');
  const actor = { _id: '507f1f77bcf86cd799439011' };
  const requestKey = randomUUID();
  const reference = trust.checkoutReference('korapay', actor, requestKey);
  const claim = { _id: `korapay:platform:${reference}`, provider: 'korapay', account: 'platform',
    user: actor._id, reference, state: 'ready', updatedAt: new Date(), initialization: { reference } };
  t.mock.method(Funding, 'findById', () => ({ lean: async () => ({ method: 'korapay', reference }) }));
  t.mock.method(Claim, 'findById', () => ({ lean: async () => claim }));
  const close = t.mock.method(Claim, 'updateOne', async () => ({ modifiedCount: 1 }));
  const verify = t.mock.method(require('../services/payment.service'), 'verifyKorapayCharge',
    async () => ({ success: false, gatewayStatus: 'pending', reference }));
  const switchPayment = () => trust.initialize('opay', actor, 2000, 'NGN', 'buyer@example.test', {}, requestKey);
  await assert.rejects(switchPayment(), { code: 'CHECKOUT_PAYMENT_IN_PROGRESS' });
  assert.equal(close.mock.callCount(), 0);
  verify.mock.mockImplementation(async () => ({ success: true, data: { reference } }));
  await assert.rejects(switchPayment(), { code: 'CHECKOUT_PAYMENT_IN_PROGRESS' });
  assert.equal(close.mock.callCount(), 0);
  verify.mock.mockImplementation(async () => ({ success: false, gatewayStatus: 'failed', reference }));
  await assert.rejects(switchPayment(), { code: 'CHECKOUT_PAYMENT_RESTART' });
  assert.equal(close.mock.callCount(), 1);
});

test('Korapay return offers a fresh checkout only when the owned reference expired unpaid', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  const { verifyKorapayPayment } = require('../controllers/payment.controller');
  const user = { _id: '507f1f77bcf86cd799439011' };
  const reference = 'dhm-expired';
  const claim = { _id: `korapay:platform:${reference}`, user: user._id, reference,
    state: 'ready', updatedAt: new Date() };
  t.mock.method(Claim, 'findById', () => ({ lean: async () => claim }));
  const close = t.mock.method(Claim, 'updateOne', async () => ({ modifiedCount: 1 }));
  const verify = t.mock.method(require('../services/payment.service'), 'verifyKorapayCharge',
    async () => ({ success: false, gatewayStatus: 'pending', reference }));
  const req = { user, params: { reference } };
  const res = { status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
  const next = error => { throw error; };
  await verifyKorapayPayment(req, res, next);
  assert.equal(res.value.retryCheckout, false);
  assert.equal(close.mock.callCount(), 0);
  verify.mock.mockImplementation(async () => ({ success: false, gatewayStatus: 'expired', reference }));
  await verifyKorapayPayment(req, res, next);
  assert.equal(res.value.retryCheckout, true);
  assert.equal(close.mock.callCount(), 1);
});

test('a changed checkout total restarts the attempt unless the old charge was paid', async t => {
  const Claim = require('../models/MarketplacePaymentClaim');
  const trust = require('../services/marketplacePaymentTrust');
  const actor = { _id: '507f1f77bcf86cd799439011' };
  const requestKey = randomUUID();
  const reference = trust.checkoutReference('korapay', actor, requestKey);
  const claim = { _id: `korapay:platform:${reference}`, provider: 'korapay', account: 'platform', amount: 2000,
    currency: 'NGN', user: actor._id, reference, state: 'ready', updatedAt: new Date(), initialization: { reference } };
  t.mock.method(require('../models/CheckoutDebit'), 'findById', () => ({ lean: async () => ({ method: 'korapay', reference }) }));
  t.mock.method(Claim, 'findById', () => ({ lean: async () => claim }));
  const close = t.mock.method(Claim, 'updateOne', async () => ({ modifiedCount: 1 }));
  const verify = t.mock.method(require('../services/payment.service'), 'verifyKorapayCharge',
    async () => ({ success: false, gatewayStatus: 'processing', reference }));
  const pay = () => trust.initialize('korapay', actor, 2500, 'NGN', 'buyer@example.test', {}, requestKey);

  // Abandoned (never completed) old charge: new key, old charge left claimable.
  await assert.rejects(pay(), { code: 'CHECKOUT_PAYMENT_RESTART' });
  assert.equal(close.mock.callCount(), 0);
  // Failed old charge: closed, then restart.
  verify.mock.mockImplementation(async () => ({ success: false, gatewayStatus: 'failed', reference }));
  await assert.rejects(pay(), { code: 'CHECKOUT_PAYMENT_RESTART' });
  assert.equal(close.mock.callCount(), 1);
  // Paid old charge: must finish that payment, not start another.
  verify.mock.mockImplementation(async () => ({ success: true, data: { reference } }));
  await assert.rejects(pay(), err => err.code === 'CHECKOUT_PAYMENT_IN_PROGRESS' && err.details?.reference === reference);
  // Gateway unreachable: cannot rule out a payment, stay blocked.
  verify.mock.mockImplementation(async () => { throw new Error('timeout'); });
  await assert.rejects(pay(), err => err.code === 'CHECKOUT_PAYMENT_IN_PROGRESS');
  assert.equal(close.mock.callCount(), 1);
});
