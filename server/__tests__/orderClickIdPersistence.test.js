// The order write path must persist a validated click id, and must never
// persist an unvalidated one. Schema-level assertions only — no DB connection.

const test   = require('node:test');
const assert = require('node:assert');

const Order        = require('../models/Order');
const WebAnalytics = require('../models/WebAnalytics');

test('Order declares the click-id fields', () => {
  const paths = Order.schema.paths;
  assert.ok(paths.clickId,         'clickId missing');
  assert.ok(paths.clickIdType,     'clickIdType missing');
  assert.ok(paths.clickIdAt,       'clickIdAt missing');
  assert.ok(paths.uploadedToAdsAt, 'uploadedToAdsAt missing');
});

test('Order.clickIdType only accepts the three Google types or empty', () => {
  const values = Order.schema.path('clickIdType').enumValues;
  assert.deepEqual([...values].sort(), ['', 'gbraid', 'gclid', 'wbraid']);
});

test('an undeclared click-id field would be silently dropped — clickId must be declared on Order', () => {
  // Mongoose strict mode drops undeclared paths without error. This repo has
  // lost POS prices to exactly that. Pin it.
  const doc = new Order({ clickId: 'ABC123', clickIdType: 'gclid' });
  assert.equal(doc.clickId, 'ABC123');
  assert.equal(doc.clickIdType, 'gclid');
});

test('WebAnalytics declares the click-id fields', () => {
  assert.ok(WebAnalytics.schema.paths.clickId,     'clickId missing');
  assert.ok(WebAnalytics.schema.paths.clickIdType, 'clickIdType missing');
  assert.ok(WebAnalytics.schema.paths.clickIdAt,   'clickIdAt missing');
});

test('Order click-id fields default to empty, never undefined', () => {
  const doc = new Order({});
  assert.equal(doc.clickId, '');
  assert.equal(doc.clickIdType, '');
  assert.equal(doc.clickIdAt, null);
  assert.equal(doc.uploadedToAdsAt, null);
});
