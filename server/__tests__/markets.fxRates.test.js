const test = require('node:test');
const assert = require('node:assert');
const { getFxRates, parseRates, _resetFxCache } = require('../services/markets/fxRates');

const body = { result: 'success', base_code: 'NGN', time_last_update_utc: 'Thu, 17 Dec 2026 00:02:32 +0000', rates: { NGN: 1, GBP: 0.000576, EUR: 0.000685, CHF: 0.00064, USD: 0.0007 } };
const ok = (b = body) => async () => ({ ok: true, json: async () => b });

test('parseRates keeps only wanted positive rates and rejects bad bodies', () => {
  const r = parseRates(body, ['NGN', 'GBP', 'XYZ']);
  assert.deepStrictEqual(r.rates, { NGN: 1, GBP: 0.000576 });
  assert.strictEqual(r.base, 'NGN');
  assert.strictEqual(parseRates({ ...body, result: 'error' }, ['GBP']), null);
  assert.strictEqual(parseRates({ ...body, base_code: 'USD' }, ['GBP']), null);
});

test('caches rates and serves them without another request', async () => {
  _resetFxCache();
  let calls = 0;
  const f = async (...a) => { calls++; return ok()(...a); };
  const first = await getFxRates(['NGN', 'GBP'], { fetchImpl: f, now: 1e12 });
  const second = await getFxRates(['NGN', 'GBP'], { fetchImpl: f, now: 1e12 + 1000 });
  assert.strictEqual(first.rates.GBP, 0.000576);
  assert.deepStrictEqual(second, first);
  assert.strictEqual(calls, 1);
});

test('no rates ever loaded + failing provider → null; last good set survives a failure', async () => {
  _resetFxCache();
  const fail = async () => { throw new Error('down'); };
  assert.strictEqual(await getFxRates(['GBP'], { fetchImpl: fail, now: 1e12 }), null);
  _resetFxCache();
  await getFxRates(['GBP'], { fetchImpl: ok(), now: 1e12 });
  const later = 1e12 + 13 * 3600 * 1000; // past the 12 h cache
  const r = await getFxRates(['GBP'], { fetchImpl: fail, now: later });
  assert.strictEqual(r.rates.GBP, 0.000576);
});
