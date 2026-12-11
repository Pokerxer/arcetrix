'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getShippingRate } = require('../controllers/shipping.controller');

async function quote(query) {
  let response;
  await getShippingRate({ query: { checkout: 'true', state: 'FCT - Abuja', lga: 'Abuja Municipal', ...query } }, {
    json(body) { response = body.data; },
  }, error => { throw error; });
  return response;
}

test('Abuja checkout quotes same-day before noon Lagos time for road, zone and free delivery', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T10:59:00Z') });
  const previousKey = process.env.GOOGLE_PLACES_API_KEY;
  process.env.GOOGLE_PLACES_API_KEY = 'fixture-key';
  t.after(() => {
    if (previousKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = previousKey;
  });
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({
    status: 'OK', rows: [{ elements: [{ status: 'OK', distance: { value: 200 } }] }],
  }) }));

  for (const [input, source, fee] of [
    [{ lat: '9.08', lon: '7.5' }, 'google', 2500],
    [{}, 'zone', 2500],
    [{ subtotal: '2000000' }, 'zone', 0],
  ]) {
    const rate = await quote(input);
    assert.deepEqual([rate.source, rate.fee, rate.deliveryDaysMin, rate.deliveryDaysMax], [source, fee, 0, 0]);
  }
});

test('the existing timing applies after the Abuja cutoff, outside Abuja and for manual quote callers', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T11:00:00Z') });
  assert.equal((await quote({})).deliveryDaysMin, 1);
  t.mock.timers.setTime(Date.parse('2026-12-11T10:00:00Z'));
  assert.equal((await quote({ state: 'Lagos', lga: 'Ikeja' })).deliveryDaysMin, 3);
  assert.equal((await quote({ checkout: undefined })).deliveryDaysMin, 1);
});
