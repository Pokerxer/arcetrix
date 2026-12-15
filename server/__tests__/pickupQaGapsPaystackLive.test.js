'use strict';
// Inspect & Pay at Pickup — OPT-IN check against Paystack's TEST mode (H1).
// Skipped unless PICKUP_PAYSTACK_LIVE_TEST=1. Refuses to run unless the key in
// server/.env (or the environment) starts with sk_test_ — a live key is never
// used. The key is never printed. Initializes one real TEST-mode transaction via
// the pickup paymentProvider ('paystack') and verifies that the unpaid
// transaction is reported as pending (Paystack "abandoned" → pending, never
// failed). No database is touched; no settlement runs. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');

const optedIn = process.env.PICKUP_PAYSTACK_LIVE_TEST === '1';

test('pickup paymentProvider against Paystack TEST mode (opt-in)', { skip: optedIn ? false : 'set PICKUP_PAYSTACK_LIVE_TEST=1 to run (Paystack TEST key only)', timeout: 60000 }, async (t) => {
  let key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    const parsed = require('dotenv').config({ path: path.join(__dirname, '..', '.env'), processEnv: {} }).parsed || {};
    key = parsed.PAYSTACK_SECRET_KEY;
  }
  // Refuse anything that is not a TEST key. Never print the key itself.
  if (typeof key !== 'string' || !key.startsWith('sk_test_')) {
    assert.fail('Refusing to run: PAYSTACK_SECRET_KEY is missing or is not a Paystack TEST key (sk_test_…).');
  }
  const keep = Object.fromEntries(['PAYSTACK_SECRET_KEY', 'PICKUP_PAYMENT_PROVIDER', 'PICKUP_FEATURE_ENABLED'].map((k) => [k, process.env[k]]));
  process.env.PAYSTACK_SECRET_KEY = key;
  process.env.PICKUP_PAYMENT_PROVIDER = 'paystack';
  t.after(() => { for (const [k, v] of Object.entries(keep)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

  const { getProvider, mapGatewayStatus } = require('../services/pickup/paymentProvider');
  const provider = getProvider();
  assert.equal(provider.name, 'paystack', 'pickup resolves the paystack adapter with a test key');
  assert.throws(() => getProvider({ PICKUP_PAYMENT_PROVIDER: 'paystack', PAYSTACK_SECRET_KEY: 'sk_live_refused' }), /not configured/i, 'a live key is refused');

  const reference = `dhp-qa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const init = await provider.initialize({
    reference, amountMinor: 10000, email: 'pickup-qa@example.com',
    metadata: { kind: 'pickup_reservation', qa: true, paymentAccount: 'platform' },
  });
  assert.match(init.checkoutUrl, /^https:\/\/checkout\.paystack\.com\//, 'TEST checkout URL returned');

  const v = await provider.verify(reference);
  t.diagnostic(`gatewayStatus=${v.gatewayStatus} status=${v.status} amountMinor=${v.amountMinor} currency=${v.currency}`);
  assert.equal(v.reference, reference);
  assert.ok(['abandoned', 'ongoing', 'pending', 'processing', 'queued'].includes(v.gatewayStatus), `unpaid gateway status: ${v.gatewayStatus}`);
  assert.equal(v.status, 'pending', 'H1: an unpaid/abandoned test transaction maps to pending, never failed');
  assert.notEqual(v.status, 'success');
  assert.equal(mapGatewayStatus(v.gatewayStatus), 'pending');
});
