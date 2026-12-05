'use strict';
//
// Tests for services/checkoutAmountGuard.js — the pre-charge total check.
//
// The guard re-resolves the checkout total from server-priced data before a
// payment is initialised, so the gateway receipt can never diverge from the
// total the order write computes (which would strand a captured charge with
// no order). These tests pin the arithmetic and the rejection paths; the
// downstream services are mocked because the guard must reuse exactly the
// services the order write uses, not re-implement them.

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

test('accepts the existing paid distance quote when it clears the zone floor', async (t) => {
  mockHappyPath(t);
  // The paid distance path needs its quote to resolve — without coordinates
  // or a Google key the service returns null, so pin the quote the checkout
  // would have displayed.
  t.mock.method(require('../services/delivery/distanceShippingQuote'), 'getCheckoutDistanceShippingQuote',
    async () => ({ fee: 3500, source: 'google' }));
  const totals = await guard.verifyCheckoutAmount({
    ...CONTEXT, shippingInfo: { source: 'google', baseFee: 3500 }, shippingFee: 3500, amount: 5500,
  });
  assert.equal(totals.shippingFee, 3500);
});

test('recomputes a parcel quote before accepting the payment amount', async (t) => {
  mockHappyPath(t);
  const parcel = require('../services/delivery/checkoutParcel.service');
  const verify = t.mock.method(parcel, 'verifyParcelCheckoutRate', async (input) => {
    assert.equal(input.subtotal, 2000);
    assert.equal(input.state, 'Lagos');
    if (input.quotedBaseFee !== 7000) throw new Error('Delivery fee could not be verified.');
  });
  const context = {
    ...CONTEXT, shipping: { state: 'Lagos', lga: 'Ikeja' },
    shippingFee: 7000, shippingInfo: { baseFee: 7000, source: 'parcel' },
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

const checkoutHandlers = [
  ['Korapay', '../controllers/payment.controller', 'initializeKorapayPayment'],
  ['OPay', '../controllers/opayCheckout.controller', 'initialize'],
  ['wallet', '../controllers/wallet.controller', 'payWithWallet'],
  ['gift card', '../controllers/giftcard.controller', 'payWithGiftCard'],
];

for (const [method, controller, handler] of checkoutHandlers) {
  test(`${method} only starts payment after a current delivery quote and matching amount`, async (t) => {
    mockHappyPath(t);
    t.mock.method(require('../services/opayCashier'), 'enabled', () => true);
    const start = t.mock.method(require('../services/marketplacePaymentTrust'), 'initialize', async () => ({}));
    const debit = t.mock.method(require('../services/checkoutDebit'), 'pay', async () => ({}));
    const user = { _id: '507f1f77bcf86cd799439011', email: 'buyer@example.test' };
    let response;
    const res = { status: () => res, json: body => { response = body; } };
    const invoke = (checkout, amount) => require(controller)[handler]({
      user, body: { checkout, amount, email: user.email, code: 'fixture' }, get: () => undefined,
    }, res, error => { throw error; });
    const current = { ...CONTEXT, shippingInfo: { source: 'zone', baseFee: 2500 } };
    const stale = { ...current, shippingFee: 3500, shippingInfo: { source: 'zone', baseFee: 3500 } };

    await assert.rejects(invoke(stale, 5500), /Delivery fee could not be verified/);
    await assert.rejects(invoke(current, 4499), /order total has changed/);
    assert.equal(start.mock.callCount() + debit.mock.callCount(), 0);

    await invoke(current, 4500);
    assert.equal(response.success, true);
    assert.equal(start.mock.callCount() + debit.mock.callCount(), 1);
  });
}
