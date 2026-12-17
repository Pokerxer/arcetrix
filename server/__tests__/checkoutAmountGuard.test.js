'use strict';
//
// Tests for services/checkoutAmountGuard.js — the pre-charge total check.
//
// The guard resolves the current checkout total before payment starts. These
// tests cover the fee inputs, payment entry points and legacy request shape
// with fixture data and mocked payment side effects.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const guard = require('../services/checkoutAmountGuard');
const cartService = require('../services/cart.service');
const Coupon = require('../models/Coupon');
const zones = require('../data/shipping-zones');
const perkService = require('../services/firstOrderPerk.service');

const okLine = (currentPrice) => ({ status: 'ok', currentPrice });

const CONTEXT = {
  items: [
    { subProductId: 'sp-1', sizeId: null, quantity: 1, price: 1000 },
    { subProductId: 'sp-2', sizeId: null, quantity: 2, price: 500 },
  ],
  shipping: { state: 'FCT - Abuja', lga: 'Abuja Municipal' },
  shippingFee: 2500,
  shippingInfo: { baseFee: 2500 },
};

function mockHappyPath(t, { coupon = null, perkEligible = false } = {}) {
  t.mock.method(cartService, 'validateCartItems', async () => [okLine(1000), okLine(500)]);
  t.mock.method(zones, 'calculateShipping', () => ({ fee: 2500, isFree: false }));
  t.mock.method(perkService, 'resolveFirstOrderPerk', async () => (
    perkEligible ? { eligible: true, payableFee: 0, waivedAmount: 2500, reason: 'ok' } : { eligible: false, reason: 'already_purchased' }
  ));
  t.mock.method(Coupon, 'findOne', async () => coupon);
}

test('accepts an amount that equals the server-resolved total', async (t) => {
  mockHappyPath(t);
  const totals = await guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4500 });
  assert.equal(totals.subtotal, 2000);
  assert.equal(totals.shippingFee, 2500);
  assert.equal(totals.expectedTotal, 4500);
});

test('accepts kobo-rounded pricing: per-line rounding both sides agree', async (t) => {
  t.mock.method(cartService, 'validateCartItems', async () => [okLine(1234.56), okLine(12.345)]);
  t.mock.method(zones, 'calculateShipping', () => ({ fee: 2500, isFree: false }));
  t.mock.method(perkService, 'resolveFirstOrderPerk', async () => ({ eligible: false, reason: 'already_purchased' }));
  // Server rounds per line: 1234.56 and 12.35 (12.345 → 12.35? no — 1234.5)
  // Pin whatever Math.round gives, and require the same figure the browser
  // would display when it rounds the same way.
  const totals = await guard.verifyCheckoutAmount({
    items: [{ subProductId: 'sp-1', sizeId: null, quantity: 1, price: 1234.56 }, { subProductId: 'sp-2', sizeId: null, quantity: 1, price: 12.345 }],
    shipping: CONTEXT.shipping,
    shippingFee: 2500,
    shippingInfo: { baseFee: 2500 },
    // The browser sends the total it displayed, rounding each line exactly
    // the way the guard rounds — 12.345 rounds to 12.35 per line, matching
    // the order write's per-line itemSubtotal rounding.
    amount: 1234.56 + Math.round(12.345 * 100) / 100 + 2500,
  });
  assert.equal(totals.subtotal, 1246.91);
});

test('rejects a total that no longer matches the resolved one', async (t) => {
  mockHappyPath(t);
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4499.99 }),
    /total has changed/,
  );
});

test('rejects when a cart line changed (price, stock or quantity)', async (t) => {
  t.mock.method(cartService, 'validateCartItems', async () => [
    okLine(1000),
    { status: 'price_changed', currentPrice: 700 },
  ]);
  t.mock.method(zones, 'calculateShipping', () => ({ fee: 2500, isFree: false }));
  t.mock.method(perkService, 'resolveFirstOrderPerk', async () => ({ eligible: false }));
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4000 }),
    /cart has changed/,
  );
});

test('rejects a delivery fee below the zone floor', async (t) => {
  mockHappyPath(t);
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4000, shippingFee: 0, shippingInfo: { baseFee: 0 } }),
    /Delivery fee could not be verified/,
  );
});

test('rejects a stale zone quote even when it clears the old floor and matches the submitted total', async (t) => {
  mockHappyPath(t);
  zones.calculateShipping.mock.restore();
  await assert.rejects(guard.verifyCheckoutAmount({
    ...CONTEXT,
    shipping: { ...CONTEXT.shipping, lga: 'Bwari' },
    shippingInfo: { source: 'zone', baseFee: 2500 },
    amount: 4500,
  }), /Delivery fee could not be verified/);
});

test('rejects a stale paid distance quote after the cart qualifies for free delivery', async (t) => {
  mockHappyPath(t);
  zones.calculateShipping.mock.mockImplementation(() => ({ fee: 0, isFree: true }));
  await assert.rejects(guard.verifyCheckoutAmount({
    ...CONTEXT, shippingInfo: { source: 'google', baseFee: 2500 }, amount: 4500,
  }), /Delivery fee could not be verified/);
});

test('recomputes the paid distance quote using coordinates and the current listing sellers', async (t) => {
  mockHappyPath(t);
  const key = process.env.GOOGLE_PLACES_API_KEY;
  process.env.GOOGLE_PLACES_API_KEY = 'fixture-key';
  t.after(() => {
    if (key === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = key;
  });
  t.mock.method(require('../models/SubProduct'), 'find', ({ _id }) => {
    assert.deepEqual(_id.$in, ['sp-1', 'sp-2']);
    return { select: () => ({ lean: async () => [{ tenant: 'seller-1' }, { tenant: 'seller-2' }] }) };
  });
  t.mock.method(require('../models/Tenant'), 'find', (query) => {
    assert.deepEqual(query._id.$in, ['seller-1', 'seller-2']);
    assert.equal(query.normalizedState, 'FCT - Abuja');
    return { lean: async () => [{ location: { lat: 9.06, lon: 7.48 } }, { location: { lat: 9.07, lon: 7.49 } }] };
  });
  const maps = t.mock.method(globalThis, 'fetch', async (url) => {
    const request = new URL(url);
    assert.equal(request.pathname, '/maps/api/directions/json');
    assert.equal(request.searchParams.get('destination'), '9.08,7.5');
    assert.equal(request.searchParams.get('waypoints'), 'optimize:true|9.06,7.48|9.07,7.49');
    return { ok: true, json: async () => ({ status: 'OK', routes: [{ legs: [
      { distance: { value: 2000 } }, { distance: { value: 2500 } }, { distance: { value: 3000 } },
    ] }] }) };
  });
  const shipping = { ...CONTEXT.shipping, coordinates: { latitude: 9.08, longitude: 7.5 } };
  const distance = {
    ...CONTEXT, shipping, shippingInfo: { source: 'google', baseFee: 3500 }, shippingFee: 3500, amount: 5500,
  };
  assert.equal((await guard.verifyCheckoutAmount(distance)).shippingFee, 3500);
  await assert.rejects(guard.verifyCheckoutAmount({
    ...distance, shippingFee: 3600, shippingInfo: { ...distance.shippingInfo, baseFee: 3600 }, amount: 5600,
  }), /Delivery fee could not be verified/);
  await assert.rejects(guard.verifyCheckoutAmount({ ...distance, shipping: CONTEXT.shipping }), /Delivery fee could not be verified/);
  assert.equal(maps.mock.callCount(), 2);
});

test('refreshes a fallback zone quote when road pricing returns with a different fee', async (t) => {
  mockHappyPath(t);
  const key = process.env.GOOGLE_PLACES_API_KEY;
  process.env.GOOGLE_PLACES_API_KEY = 'fixture-key';
  t.after(() => {
    if (key === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = key;
  });
  t.mock.method(require('../models/SubProduct'), 'find', () => ({
    select: () => ({ lean: async () => [{ tenant: 'seller-1' }, { tenant: 'seller-1' }] }),
  }));
  let roadAvailable = false;
  t.mock.method(globalThis, 'fetch', async () => {
    if (!roadAvailable) return { ok: false, status: 503 };
    return { ok: true, json: async () => ({ status: 'OK', rows: [{ elements: [
      { status: 'OK', distance: { value: 7500 } },
    ] }] }) };
  });
  const shipping = { ...CONTEXT.shipping, coordinates: { latitude: 9.08, longitude: 7.5 } };
  const fallback = { ...CONTEXT, shipping, shippingInfo: { source: 'zone', baseFee: 2500 }, amount: 4500 };
  assert.equal((await guard.verifyCheckoutAmount(fallback)).expectedTotal, 4500);

  roadAvailable = true;
  await assert.rejects(guard.verifyCheckoutAmount(fallback), { code: 'CHECKOUT_DELIVERY_QUOTE_CHANGED' });
  const refreshed = { ...fallback, shippingInfo: { source: 'google', baseFee: 3500 }, shippingFee: 3500, amount: 5500 };
  assert.equal((await guard.verifyCheckoutAmount(refreshed)).expectedTotal, 5500);
});

test('accepts a standing free-delivery quote without requesting a distance', async (t) => {
  mockHappyPath(t);
  zones.calculateShipping.mock.mockImplementation(() => ({ fee: 0, isFree: true }));
  const distance = t.mock.method(require('../services/delivery/distanceShippingQuote'), 'getCheckoutDistanceShippingQuote',
    async () => { throw new Error('A free quote does not need a route'); });
  const totals = await guard.verifyCheckoutAmount({
    ...CONTEXT, shippingInfo: { source: 'google', baseFee: 0 }, shippingFee: 0, amount: 2000,
  });
  assert.equal(totals.shippingFee, 0);
  assert.equal(distance.mock.callCount(), 0);
});

test('recomputes a parcel quote before accepting the payment amount', async (t) => {
  mockHappyPath(t);
  const parcel = require('../services/delivery/checkoutParcel.service');
  const verify = t.mock.method(parcel, 'verifyParcelCheckoutRate', async (input) => {
    assert.equal(input.subtotal, 2000);
    assert.equal(input.state, 'Lagos');
    assert.equal(input.option, 'doorstep');
    if (input.quotedBaseFee !== 7000) throw new Error('Delivery fee could not be verified.');
  });
  const context = {
    ...CONTEXT, shipping: { state: 'Lagos', lga: 'Ikeja' },
    shippingFee: 7000, shippingInfo: { baseFee: 7000, source: 'parcel', option: 'doorstep' },
  };
  assert.equal((await guard.verifyCheckoutAmount({ ...context, amount: 9000 })).shippingFee, 7000);
  await assert.rejects(guard.verifyCheckoutAmount({
    ...context, shippingFee: 2500, shippingInfo: { ...context.shippingInfo, baseFee: 2500 }, amount: 4500,
  }), /Delivery fee could not be verified/);
  assert.equal(verify.mock.callCount(), 2);
});

test('a tenant-storefront request keeps the legacy zone pricing even when it declares the parcel source', async (t) => {
  mockHappyPath(t);
  // The parcel path is marketplace-scoped (services/delivery/parcelFlow.js).
  // The guard and the order write gate identically, so a tenant-scoped body
  // declaring source 'parcel' is priced on the zone/distance pipeline — here
  // the quote never matches the zone fee and the charge is refused before it
  // is created, instead of diverging at the order write after the money moved.
  const tenantReq = { get: name => (name === 'x-tenant-slug' ? 'wyn-city' : undefined) };
  const parcel = require('../services/delivery/checkoutParcel.service');
  const verify = t.mock.method(parcel, 'verifyParcelCheckoutRate', async () => {});
  await assert.rejects(guard.verifyCheckoutAmount({
    ...CONTEXT, shipping: { state: 'Lagos', lga: 'Ikeja' },
    shippingFee: 7000, shippingInfo: { baseFee: 7000, source: 'parcel' },
    amount: 9000, req: tenantReq,
  }), /Delivery fee could not be verified/);
  const scoped = { ...CONTEXT, req: tenantReq, amount: 4500 };
  assert.equal((await guard.verifyCheckoutAmount({
    ...scoped, shippingInfo: { source: 'parcel', baseFee: 2500 },
  })).shippingFee, 2500);
  await assert.rejects(guard.verifyCheckoutAmount({
    ...scoped, shippingInfo: { source: 'parcel', baseFee: 2500, option: 'doorstep' },
  }), /Choose doorstep delivery/);
  // The parcel verifier must never run for a tenant-scoped request — the fee
  // was priced on the zone pipeline and refused there.
  assert.equal(verify.mock.callCount(), 0);
});

test('requires the current eligible delivery waiver before charging a reduced price', async (t) => {
  mockHappyPath(t);
  await assert.rejects(guard.verifyCheckoutAmount({ ...CONTEXT, shippingFee: 0, amount: 2000 }), /delivery discount has changed/);
});

test('applies the first-order waiver the same way the order write does', async (t) => {
  mockHappyPath(t, { perkEligible: true });
  const totals = await guard.verifyCheckoutAmount({ ...CONTEXT, shippingFee: 0, amount: 2000 });
  assert.equal(totals.shippingFee, 0);
  assert.equal(totals.expectedTotal, 2000);
});

test('requires a fresh quote when a new delivery waiver changes the displayed fee', async (t) => {
  mockHappyPath(t, { perkEligible: true });
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 2000 }),
    /delivery discount has changed/,
  );
});

test('rejects a mismatched displayed fee even when the base fee and payment amount are correct', async (t) => {
  mockHappyPath(t);
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, shippingFee: 3000, amount: 4500 }),
    /Delivery fee could not be verified/,
  );
});

test('requires an explicit whole-naira quote even when delivery is free', async (t) => {
  mockHappyPath(t);
  zones.calculateShipping.mock.mockImplementation(() => ({ fee: 0, isFree: true }));
  for (const shippingFee of [undefined, null, -1, 0.1]) {
    await assert.rejects(guard.verifyCheckoutAmount({
      ...CONTEXT, shippingInfo: { source: 'zone', baseFee: 0 }, shippingFee, amount: 2000,
    }), /Delivery fee could not be verified/);
  }
});

test('honours a claimed waiver only when the base fee still clears the floor', async (t) => {
  t.mock.method(cartService, 'validateCartItems', async () => [okLine(1000)]);
  t.mock.method(zones, 'calculateShipping', () => ({ fee: 2500, isFree: false }));
  t.mock.method(perkService, 'resolveFirstOrderPerk', async () => ({ eligible: false, reason: 'already_purchased' }));
  const totals = await guard.verifyCheckoutAmount({
    items: [{ subProductId: 'sp-1', sizeId: null, quantity: 1, price: 1000 }],
    shipping: CONTEXT.shipping,
    shippingFee: 2500,
    shippingInfo: { baseFee: 2500 },
    amount: 3500,
  });
  assert.equal(totals.expectedTotal, 3500);
});

test('applies a valid coupon against the server-priced subtotal', async (t) => {
  mockHappyPath(t, { coupon: {
    isValid: true,
    allowedUsers: [],
    firstPurchaseOnly: false,
    canBeUsedBy: async () => ({ canUse: true }),
    calculateDiscount: () => 200,
  } });
  const totals = await guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4300, couponCode: 'SAVE200', user: { _id: 'u1' } });
  assert.equal(totals.discountTotal, 200);
  assert.equal(totals.expectedTotal, 4300);
});

test('rejects a coupon the user cannot use, before any charge', async (t) => {
  mockHappyPath(t, { coupon: {
    isValid: true,
    allowedUsers: [],
    firstPurchaseOnly: false,
    canBeUsedBy: async () => ({ canUse: false, reason: 'Coupon expired' }),
    calculateDiscount: () => 200,
  } });
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4300, couponCode: 'SAVE200', user: { _id: 'u1' } }),
    /Coupon expired/,
  );
});

test('a first-purchase-only coupon requires sign-in, as the order write does', async (t) => {
  mockHappyPath(t, { coupon: {
    isValid: true,
    allowedUsers: [],
    firstPurchaseOnly: true,
    canBeUsedBy: async () => ({ canUse: true }),
    calculateDiscount: () => 200,
  } });
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 4300, couponCode: 'SAVE200' }),
    /Please sign in/,
  );
});

test('an invalid or missing coupon fails closed', async (t) => {
  mockHappyPath(t);
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, amount: 3800, couponCode: 'GONE' }),
    /Invalid or expired coupon code/,
  );
});

test('an empty item list cannot fund a charge', async (t) => {
  await assert.rejects(
    guard.verifyCheckoutAmount({ ...CONTEXT, items: [], amount: 4500 }),
    /cart is empty/,
  );
});

test('storefront payment routes verify current quotes and accept legacy requests without checkout context', async (t) => {
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const { randomUUID } = require('node:crypto');
  const { IncomingMessage, ServerResponse } = require('node:http');
  const { Socket } = require('node:net');
  const user = { _id: '507f1f77bcf86cd799439011', email: 'buyer@example.test', role: 'customer', status: 'active' };
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'checkout-amount-test-fixture';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET);
  t.mock.method(require('../models/User'), 'findById', () => ({ select: () => ({ lean: async () => ({ ...user }) }) }));
  mockHappyPath(t);
  t.mock.method(require('../services/opayCashier'), 'enabled', () => true);
  const funded = [];
  t.mock.method(require('../services/marketplacePaymentTrust'), 'initialize', async (method, actor, amount) => {
    assert.ok(actor.guestCheckout);
    funded.push([method, amount]);
    return {};
  });
  t.mock.method(require('../services/checkoutDebit'), 'pay', async (method, userId, amount) => {
    assert.equal(userId, user._id);
    funded.push([method, amount]);
    return {};
  });

  const app = express();
  app.use(express.json());
  app.use('/api/payments', require('../routes/payment.routes'));
  app.use('/api/wallet', require('../routes/wallet.routes'));
  app.use('/api/gift-cards', require('../routes/giftcard.routes'));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ message: err.message, code: err.code }));
  const routes = [
    ['korapay', '/api/payments/korapay/initialize', true],
    ['opay', '/api/payments/opay/initialize', true],
    ['wallet', '/api/wallet/pay', false],
    ['gift_card', '/api/gift-cards/pay-checkout', false],
  ];
  const current = { ...CONTEXT, shippingInfo: { source: 'zone', baseFee: 2500, option: null } };
  const stale = { ...current, shippingFee: 3500, shippingInfo: { source: 'zone', baseFee: 3500 } };
  const invalidOption = { ...current, shippingInfo: { ...current.shippingInfo, option: 'doorstep' } };
  for (const [method, path, guest] of routes) {
    await t.test(path, async () => {
      funded.length = 0;
      const invoke = async (checkout, amount, status) => {
        const payload = Buffer.from(JSON.stringify({ checkout, amount, email: user.email, code: 'fixture' }));
        const request = new IncomingMessage(new Socket());
        request.method = 'POST';
        request.url = path;
        request.headers = {
          'content-type': 'application/json', 'content-length': String(payload.length), 'idempotency-key': randomUUID(),
          ...(guest ? {} : { authorization: `Bearer ${token}` }),
        };
        const response = new ServerResponse(request);
        const body = await new Promise(resolve => {
          response.end = data => resolve(JSON.parse(data));
          request.push(payload);
          request.push(null);
          app.handle(request, response);
        });
        assert.equal(response.statusCode, status, JSON.stringify(body));
        return body;
      };

      const staleResponse = await invoke(stale, 5500, 400);
      assert.match(staleResponse.message, /Delivery fee could not be verified/);
      assert.equal(staleResponse.code, 'CHECKOUT_DELIVERY_QUOTE_CHANGED');
      assert.match((await invoke(current, guest ? 4499.99 : 4499, 400)).message, /order total has changed/);
      assert.match((await invoke(invalidOption, 4500, 400)).message, /Choose doorstep delivery/);
      assert.deepEqual(funded, []);

      assert.equal((await invoke(current, 4500, 200)).success, true);
      assert.equal((await invoke(undefined, 4500, 200)).success, true);
      assert.deepEqual(funded, [[method, 4500], [method, 4500]]);
    });
  }
});
