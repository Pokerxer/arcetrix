'use strict';
// Weight-based order-fee path — marketplace checkout delivery integration.
//
// Pins the final fee pipeline the checkout charge guard and the order write
// both verify against: getParcelCheckoutRate (weight model + the legacy zone
// floor) is the single pricing function shared by the estimate response, the
// guard and the order write, so all three agree by construction.
//
// Also pins the delivery-option contract and marketplace scope.
const test = require('node:test');
const assert = require('node:assert/strict');

const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const Tenant = require('../models/Tenant');

const {
  getParcelCheckoutRate,
  verifyParcelCheckoutRate,
  normaliseDeliveryOption,
  applyLegacyZoneFloor,
} = require('../services/delivery/checkoutParcel.service');
const { isParcelCheckoutRequest, PARCEL_QUOTE_SOURCE } = require('../services/delivery/parcelFlow');

const chain = rows => ({ select: () => ({ lean: () => Promise.resolve(rows) }) });

// 2× 70cl from an FCT tenant to Lagos — the audited example cart (~2.56 kg).
const CART = {
  items: [
    { subProductId: 'sp1', sizeId: 's1', quantity: 2 },
  ],
  state: 'Lagos',
  lga: 'Ikeja',
  subtotal: 52_000,
};

function mockParcelCatalog(t) {
  t.mock.method(SubProduct, 'find', () => chain([{ _id: 'sp1', tenant: 't1' }]));
  t.mock.method(Size, 'find', () => chain([
    { _id: 's1', tenant: 't1', subproduct: 'sp1', size: '70cl' },
  ]));
  t.mock.method(Tenant, 'find', () => chain([{ _id: 't1', normalizedState: 'FCT - Abuja' }]));
}

// ── Legacy zone floor kept as a minimum ──────────────────────────────────────
test('parcel order fees never undercut the legacy zone floor', () => {
  // An intra-style ₦1,000 fee (e.g. a future pickup corridor) is lifted to the
  // ₦2,500 floor the legacy order write enforces for non-free orders.
  assert.equal(applyLegacyZoneFloor(1_000, { state: 'FCT - Abuja', lga: 'Abuja Municipal', subtotal: 50_000 }), 2_500);
  // A weight-model fee above the floor is untouched — the ₦20,000 Lagos zone
  // fee must NOT become a minimum for the parcel model.
  assert.equal(applyLegacyZoneFloor(7_000, { state: 'Lagos', lga: 'Ikeja', subtotal: 50_000 }), 7_000);
  // The floor vanishes exactly when the legacy write floors at zero: the
  // standing free-delivery thresholds (₦2M FCT / ₦10M elsewhere) — a free
  // cart's zero fee is never lifted.
  assert.equal(applyLegacyZoneFloor(0, { state: 'FCT - Abuja', lga: 'Abuja Municipal', subtotal: 2_000_000 }), 0);
  assert.equal(applyLegacyZoneFloor(0, { state: 'Lagos', lga: 'Ikeja', subtotal: 10_000_000 }), 0);
});

test('the checkout rate itself carries the floor', async t => {
  mockParcelCatalog(t);
  const rate = await getParcelCheckoutRate(CART);
  assert.equal(rate.fee, 7_000);
  // `baseFee` is attached by the first-order-perk wrapper in the controller;
  // at this layer the floor is already inside `fee`.
  // The order-write verifier agrees on the same final figure.
  assert.deepEqual(await verifyParcelCheckoutRate({ ...CART, quotedBaseFee: 7_000 }), rate);
  await assert.rejects(verifyParcelCheckoutRate({ ...CART, quotedBaseFee: 2_500 }), /Delivery fee could not be verified/);
});

// ── Delivery option contract ─────────────────────────────────────────────────
test('checkout returns both delivery options with fee, eta and pickup points', async t => {
  mockParcelCatalog(t);
  const rate = await getParcelCheckoutRate(CART);
  assert.equal(rate.optionType, 'doorstep');

  const doorstep = rate.options.find(option => option.type === 'doorstep');
  const pickup = rate.options.find(option => option.type === 'pickup');
  assert.equal(doorstep.fee, rate.fee);
  assert.deepEqual([doorstep.daysMin, doorstep.daysMax], [3, 5]);
  // Pickup is materially cheaper for the same cart, but stays an estimate:
  // paid collection requires confirmed carrier pickup locations.
  assert.equal(pickup.fee, 2_500);
  assert.ok(pickup.fee < doorstep.fee);
  assert.deepEqual([pickup.daysMin, pickup.daysMax], [2, 3]);
  assert.equal(pickup.checkoutAvailable, false);
  assert.deepEqual(pickup.points, []);
});

test('a paid park-pickup order is rejected while pickup is unconfirmed', async t => {
  mockParcelCatalog(t);
  await assert.rejects(
    getParcelCheckoutRate({ ...CART, option: 'pickup' }),
    /Park collection is not available/,
  );
});

test('checkout option fees and ETAs cover the full cart when a local seller is first', async t => {
  const localLine = { subProductId: 'sp2', sizeId: 's2', quantity: 1 };
  t.mock.method(SubProduct, 'find', () => chain([
    { _id: 'sp1', tenant: 't1' }, { _id: 'sp2', tenant: 't2' },
  ]));
  t.mock.method(Size, 'find', () => chain([
    { _id: 's1', tenant: 't1', subproduct: 'sp1', size: '70cl' },
    { _id: 's2', tenant: 't2', subproduct: 'sp2', size: '70cl' },
  ]));
  t.mock.method(Tenant, 'find', () => chain([
    { _id: 't1', normalizedState: 'FCT - Abuja' }, { _id: 't2', normalizedState: 'Lagos' },
  ]));

  const cart = { ...CART, items: [localLine, ...CART.items], subtotal: 78_000 };
  const rate = await getParcelCheckoutRate(cart);
  assert.equal(rate.fee, 9_500);
  assert.deepEqual([rate.deliveryDaysMin, rate.deliveryDaysMax], [3, 5]);
  const [doorstep, pickup] = rate.options;
  assert.equal(doorstep.fee, 9_500);
  assert.equal(doorstep.eta, '3–5 days');
  assert.equal(pickup.fee, 3_500);
  assert.equal(pickup.eta, '2–3 days');
  assert.equal(pickup.checkoutAvailable, false);
  assert.deepEqual((await getParcelCheckoutRate({ ...cart, items: [...cart.items].reverse() })).options, rate.options);
});

test('a pricing flag alone cannot make park collection payable', async t => {
  mockParcelCatalog(t);
  const rates = require('../data/interstate-rates');
  const quoteInterstate = rates.quoteInterstate;
  t.mock.method(rates, 'quoteInterstate', input => {
    const quote = quoteInterstate(input);
    return { ...quote, pickup: { ...quote.pickup, checkoutAvailable: true } };
  });
  // Load the real service with the simulated rate-table flag. No fulfillment is configured.
  const servicePath = require.resolve('../services/delivery/checkoutParcel.service');
  const originalModule = require.cache[servicePath];
  delete require.cache[servicePath];
  t.after(() => { require.cache[servicePath] = originalModule; });
  const parcel = require(servicePath);

  await assert.rejects(
    parcel.verifyParcelCheckoutRate({ ...CART, option: 'pickup', quotedBaseFee: 2_500 }),
    { statusCode: 400, message: /Park collection is not available/ },
  );
  const rate = await parcel.getParcelCheckoutRate(CART);
  assert.equal(rate.options.find(option => option.type === 'pickup').checkoutAvailable, false);
});

test('delivery option values are normalised and validated', () => {
  assert.equal(normaliseDeliveryOption(undefined), 'doorstep');
  assert.equal(normaliseDeliveryOption('PICKUP'), 'pickup');
  assert.throws(() => normaliseDeliveryOption('drone'), /delivery option/);
  assert.throws(() => normaliseDeliveryOption(42), /delivery option/);
});

// ── Marketplace flow scoping ─────────────────────────────────────────────────
test('the parcel pricing path only applies to marketplace requests', () => {
  assert.equal(PARCEL_QUOTE_SOURCE, 'parcel');
  const req = header => ({ get: name => header[name] || undefined });
  // Declared by the marketplace checkout and not tenant-scoped → parcel path.
  assert.equal(isParcelCheckoutRequest({ source: 'parcel' }, req({})), true);
  // A tenant storefront keeps the legacy zone pricing even if the body
  // declares the parcel source — the platform middleware injects the tenant
  // headers on subdomains only, so their presence scopes the request.
  assert.equal(isParcelCheckoutRequest({ source: 'parcel' }, req({ 'x-tenant-slug': 'wyn-city' })), false);
  assert.equal(isParcelCheckoutRequest({ source: 'parcel' }, req({ 'x-is-tenant-site': '1' })), false);
  // Legacy quotes never take the parcel path.
  assert.equal(isParcelCheckoutRequest({ source: 'zone' }, req({})), false);
  assert.equal(isParcelCheckoutRequest(null, req({})), false);
});

// ── Order write records the chosen option ────────────────────────────────────
test('the Order schema records the chosen delivery option', () => {
  const Order = require('../models/Order');
  const doc = new Order({
    orderNumber: 'DH-TEST-OPT',
    subtotal: 52_000,
    totalAmount: 59_000,
    paymentMethod: 'bank_transfer',
    items: [],
    shippingMethod: 'pickup',
    shippingInfo: { optionType: 'pickup', pickupPoint: 'Jibowu Park', source: 'parcel' },
  });
  const err = doc.validateSync();
  assert.equal(err, undefined);
  assert.equal(doc.shippingMethod, 'pickup');
  assert.equal(doc.shippingInfo.optionType, 'pickup');

  const rejected = new Order({
    orderNumber: 'DH-TEST-OPT2',
    subtotal: 0, totalAmount: 0, paymentMethod: 'bank_transfer', items: [],
    shippingMethod: 'drone',
  });
  assert.ok(rejected.validateSync()?.errors.shippingMethod, 'unknown shipping methods must be rejected');
});
