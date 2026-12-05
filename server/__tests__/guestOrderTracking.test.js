'use strict';
// Guest order tracking — audit leftover item 12 (docs/memory/cx-conversion-audit-fixes.md).
// POST /api/orders/track: order number + the email OR phone used at checkout →
// a strict public-safe status projection. Both fields are always required and
// every failure returns ONE constant message, so neither field can be probed
// on its own and no order can be enumerated.
//
// Runs through the real route chain (limiter → validator → controller) with the
// Mongoose model mocked — the same pattern as interstateDeliveryPricing.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');

const Order = require('../models/Order');
const AuditLog = require('../models/AuditLog');
const router = require('../routes/order.routes');
const { FAILURE_MESSAGE } = require('../services/guestOrderTracking');

const routeLayer = router.stack.find(
  (layer) => layer.route && layer.route.methods.post && layer.route.path === '/track'
);
assert.ok(routeLayer, 'POST /track must exist on order.routes.js');
const chain = routeLayer.route.stack.map((layer) => layer.handle);
assert.ok(chain.length >= 3, 'POST /track wires limiter, validation and controller');

let ipCounter = 0;
const nextIp = () => `10.77.${++ipCounter}.1`;

/**
 * Runs the real route chain (limiter → validator → controller) against a fake
 * req/res. The final middleware (the controller) terminates the response
 * without calling next(), and the limiter responds 429 without calling next(),
 * so completion is detected from the response being written — not from next().
 */
function runChain(req) {
  return new Promise((resolve, reject) => {
    let statusCode = 0;
    let responseBody = null;
    let responded = false;
    const res = {
      status(code) { statusCode = code; responded = true; return res; },
      json(payload) { responseBody = payload; responded = true; return res; },
      send(payload) { responseBody = payload; responded = true; return res; },
      setHeader() {},
      set() {},
    };
    let index = 0;
    const next = (error) => {
      if (error) return reject(error);
      if (index >= chain.length) return resolve({ statusCode, body: responseBody });
      const middleware = chain[index++];
      Promise.resolve(middleware(req, res, next)).then(() => {
        if (responded) resolve({ statusCode, body: responseBody });
      }, reject);
    };
    next();
  });
}

async function runRoute(body) {
  const ip = nextIp();
  const req = {
    method: 'POST', url: '/track', ip, headers: {}, body, socket: { remoteAddress: ip },
    app: { get: () => false }, // express app settings, as the limiter's trust-proxy check expects
  };
  return runChain(req);
}

const PLACED_AT = '2026-11-28T10:00:00.000Z';

function guestOrder(overrides = {}) {
  return {
    _id: 'orderdoc1',
    orderNumber: 'DH2605130001',
    user: null,
    status: 'shipped',
    paymentStatus: 'paid',
    currency: 'NGN',
    placedAt: PLACED_AT,
    paidAt: PLACED_AT,
    shippedAt: '2026-12-01T09:00:00.000Z',
    shippingMethod: 'standard',
    shippingInfo: { daysMin: 3, daysMax: 5, zoneLabel: 'North Central', source: 'parcel', distanceKm: 740, isFree: false },
    shippingAddress: {
      fullName: 'Ada Obi',
      email: 'ada@example.com',
      phone: '08031234567',
      addressLine1: '12 Gana Street',
      addressLine2: 'Maitama',
      city: 'Maitama',
      lga: 'Maitama',
      state: 'FCT - Abuja',
      country: 'Nigeria',
      postalCode: '904101',
      landmark: 'Opposite the park',
    },
    items: [{
      product: { name: "Hendrick's Gin", slug: 'hendricks-gin' },
      subproduct: '507f191e810c19729de860ea',
      size: { displayName: '70cl', size: '70cl' },
      tenant: '507f1f77bcf86cd799439011',
      quantity: 2,
      priceAtPurchase: 26000,
      itemSubtotal: 52000,
      discountAmount: 0,
      vendorPriceAtPurchase: 18000,
      tenantRevenueShare: 36000,
      platformCommission: 16000,
    }],
    ...overrides,
  };
}

function mockOrderFindOne(t, row) {
  const calls = [];
  t.mock.method(Order, 'findOne', (filter) => {
    calls.push(filter);
    return {
      populate: () => ({
        populate: () => ({ lean: async () => (typeof row === 'function' ? row(filter) : row) }),
      }),
    };
  });
  return calls;
}

function mockAuditLog(t) {
  const docs = [];
  t.mock.method(AuditLog, 'create', async (doc) => { docs.push(doc); return doc; });
  return docs;
}

test('happy path: correct reference and checkout email return a strict public-safe projection', async (t) => {
  mockOrderFindOne(t, guestOrder());
  const audits = mockAuditLog(t);

  const { statusCode, body } = await runRoute({ orderReference: 'DH2605130001', contact: 'ADA@example.com' });

  assert.equal(statusCode, 200);
  assert.equal(body.success, true);
  const view = body.data.order;
  assert.deepEqual(Object.keys(view).sort(),
    ['currency', 'delivery', 'destination', 'items', 'note', 'orderNumber', 'paymentStatus', 'placedAt', 'status']);
  assert.equal(view.orderNumber, 'DH2605130001');
  assert.equal(view.status, 'shipped');
  assert.equal(view.paymentStatus, 'paid');
  assert.deepEqual(view.destination, { city: 'Maitama', state: 'FCT - Abuja' });
  assert.deepEqual(view.delivery, { method: 'standard', etaDaysMin: 3, etaDaysMax: 5, zoneLabel: 'North Central' });
  assert.deepEqual(view.items, [{
    name: "Hendrick's Gin", size: '70cl', quantity: 2, priceAtPurchase: 26000, itemSubtotal: 52000,
  }]);
  assert.equal(typeof view.note, 'string');
  assert.ok(view.note.length > 0);

  // Strict projection: nothing internal, nothing identifying, ever.
  const flat = JSON.stringify(body);
  for (const forbidden of [
    'costPrice', 'vendorPriceAtPurchase', 'tenantRevenueShare', 'platformCommission',
    '507f1f77bcf86cd799439011', '507f191e810c19729de860ea', 'orderdoc1',
    'ada@example.com', 'shippingAddress', 'paymentReference', 'fullName',
  ]) {
    assert.ok(!flat.includes(forbidden), `projection leaked ${forbidden}`);
  }

  // The lookup is audited without storing the contact.
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, 'GUEST_ORDER_TRACK');
  assert.equal(audits[0].actorRole, 'system');
  assert.equal(audits[0].actionCategory, 'auth');
  assert.equal(audits[0].result, 'success');
  assert.equal(String(audits[0].targetId), 'orderdoc1');
  assert.ok(!JSON.stringify(audits[0]).includes('ada@example.com'));
  assert.ok(!JSON.stringify(audits[0]).includes('08031234567'));
});

test('wrong contact and unknown reference fail with the same constant message', async (t) => {
  const calls = mockOrderFindOne(t, (filter) => {
    const asked = filter.orderNumber.$in[0];
    return asked === 'DH2605130001' ? guestOrder() : null;
  });
  const audits = mockAuditLog(t);

  const wrongContact = await runRoute({ orderReference: 'DH2605130001', contact: 'other@example.com' });
  assert.equal(wrongContact.statusCode, 404);
  assert.equal(wrongContact.body.success, false);
  assert.equal(wrongContact.body.message, FAILURE_MESSAGE);

  const unknownRef = await runRoute({ orderReference: 'DH9999999999', contact: 'ada@example.com' });
  assert.equal(unknownRef.statusCode, 404);
  assert.equal(unknownRef.body.message, FAILURE_MESSAGE);
  assert.equal(wrongContact.body.message, unknownRef.body.message);

  assert.equal(audits[0].result, 'failure');
  assert.equal(audits[1].result, 'failure');
  assert.ok(audits.every((doc) => doc.targetId === undefined));
  assert.equal(calls.length, 2);
});

test('a phone contact matches across +234 and 0803 formats', async (t) => {
  mockOrderFindOne(t, guestOrder());
  mockAuditLog(t);
  const { statusCode } = await runRoute({ orderReference: 'DH2605130001', contact: '+234 803 123 4567' });
  assert.equal(statusCode, 200);
});

test('bare Mongo document ids are refused without a lookup', async (t) => {
  const calls = mockOrderFindOne(t, guestOrder());
  mockAuditLog(t);
  const { statusCode, body } = await runRoute({
    orderReference: '507f1f77bcf86cd799439011', contact: 'ada@example.com',
  });
  assert.equal(statusCode, 404);
  assert.equal(body.message, FAILURE_MESSAGE);
  assert.equal(calls.length, 0);
});

test('an order with no checkout contact on file can never be matched', async (t) => {
  mockOrderFindOne(t, guestOrder({
    shippingAddress: { city: 'Maitama', state: 'FCT - Abuja' },
  }));
  mockAuditLog(t);
  const { statusCode, body } = await runRoute({ orderReference: 'DH2605130001', contact: '08031234567' });
  assert.equal(statusCode, 404);
  assert.equal(body.message, FAILURE_MESSAGE);
});

test('both fields are required before any lookup happens', async (t) => {
  mockOrderFindOne(t, guestOrder());
  await assert.rejects(
    () => runRoute({ orderReference: 'DH2605130001' }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    () => runRoute({ orderReference: '', contact: 'ada@example.com' }),
    (error) => error.statusCode === 400
  );
});

test('the route is rate-limited per IP on top of the lookup', async (t) => {
  mockOrderFindOne(t, guestOrder());
  mockAuditLog(t);
  // Own fixed IP for this test so other tests' lookups never share the bucket.
  const ip = '10.77.250.9';
  const statuses = [];
  for (let attempt = 0; attempt < 9; attempt++) {
    const req = {
      method: 'POST', url: '/track', ip, headers: {}, socket: { remoteAddress: ip },
      app: { get: () => false },
      body: { orderReference: 'DH2605130001', contact: 'ada@example.com' },
    };
    const { statusCode, body } = await runChain(req);
    statuses.push(statusCode);
    if (statusCode === 429) assert.equal(body.message, 'Too many tracking attempts. Please try again in a few minutes.');
  }
  assert.deepEqual(statuses.slice(0, 8), [200, 200, 200, 200, 200, 200, 200, 200]);
  assert.equal(statuses[8], 429);
});
