// Offline conversion upload. Two things must never happen: uploading an order
// twice, and uploading revenue that was never collected.

const test   = require('node:test');
const assert = require('node:assert');

const {
  selectUploadableOrders,
  buildConversionPayload,
  uploadConversions,
} = require('../services/adsConversionUpload.service');

const NOW = new Date('2026-09-03T12:00:00.000Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000);

const base = {
  _id: 'o1',
  clickId: 'CLICK1',
  clickIdType: 'gclid',
  clickIdAt: daysAgo(2),
  status: 'delivered',
  uploadedToAdsAt: null,
  platformCommissionTotal: 5000,
  createdAt: daysAgo(2),
};

test('only fulfilled orders are uploadable', () => {
  const orders = [
    { ...base, _id: 'delivered', status: 'delivered' },
    { ...base, _id: 'shipped',   status: 'shipped'   },
    { ...base, _id: 'pending',   status: 'pending'   },
    { ...base, _id: 'cancelled', status: 'cancelled' },
    { ...base, _id: 'refunded',  status: 'refunded'  },
  ];
  const ids = selectUploadableOrders(orders, { now: NOW }).map((o) => o._id);
  assert.deepEqual(ids, ['delivered', 'shipped']);
});

test('an already-uploaded order is never uploaded again', () => {
  const orders = [{ ...base, uploadedToAdsAt: daysAgo(1) }];
  assert.deepEqual(selectUploadableOrders(orders, { now: NOW }), []);
});

test('an order with no click id is skipped', () => {
  assert.deepEqual(selectUploadableOrders([{ ...base, clickId: '' }], { now: NOW }), []);
});

test('a click older than the 90-day window is skipped', () => {
  assert.deepEqual(selectUploadableOrders([{ ...base, clickIdAt: daysAgo(91) }], { now: NOW }), []);
});

test('the uploaded value is contribution, not gross order total', () => {
  const payload = buildConversionPayload(
    { ...base, total: 80000, platformCommissionTotal: 5000 },
    { conversionActionId: 'CA1' },
  );
  assert.equal(payload.conversionValue, 5000, 'must upload margin, not revenue');
  assert.equal(payload.currencyCode, 'NGN');
  assert.equal(payload.gclid, 'CLICK1');
});

test('upload marks each order and reports counts', async () => {
  const calls = [];
  const client = { uploadClickConversions: async (p) => { calls.push(p); return { ok: true }; } };
  const marked = [];

  const result = await uploadConversions({
    orders: [{ ...base, _id: 'a' }, { ...base, _id: 'b' }],
    client,
    conversionActionId: 'CA1',
    now: NOW,
    markUploaded: async (id) => { marked.push(id); },
  });

  assert.equal(result.uploaded, 2);
  assert.equal(result.failed, 0);
  assert.deepEqual(marked, ['a', 'b']);
  assert.equal(calls.length, 2);
});

test('one failure does not abort the batch and does not mark that order', async () => {
  const marked = [];
  const client = {
    uploadClickConversions: async (p) => {
      if (p.gclid === 'BAD') throw new Error('rejected by Google');
      return { ok: true };
    },
  };

  const result = await uploadConversions({
    orders: [
      { ...base, _id: 'a', clickId: 'GOOD' },
      { ...base, _id: 'b', clickId: 'BAD'  },
      { ...base, _id: 'c', clickId: 'GOOD' },
    ],
    client,
    conversionActionId: 'CA1',
    now: NOW,
    markUploaded: async (id) => { marked.push(id); },
  });

  assert.equal(result.uploaded, 2);
  assert.equal(result.failed, 1);
  assert.deepEqual(marked, ['a', 'c'], 'the failed order must remain unmarked so it retries');
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].orderId, 'b');
});
