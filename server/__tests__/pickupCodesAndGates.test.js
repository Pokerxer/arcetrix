'use strict';
// No-DB: reservation code helpers, provider safety, and customer/POS route gates.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { mockAuthUser, ROLE_USERS } = require('./helpers/routeAuthHarness');
process.env.PICKUP_CODE_PEPPER = process.env.PICKUP_CODE_PEPPER || 'pickup-unit-test-pepper-0123456789';
const codes = require('../services/pickup/codes');
const { getProvider } = require('../services/pickup/paymentProvider');
const { posPromotionRisk } = require('../services/pickup/posPromotions');

test('backup codes: format, Crockford normalisation, branch-bound hash', () => {
  for (let i = 0; i < 50; i += 1) assert.match(codes.newBackupCode(), /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(codes.normaliseBackup('abcd efgh'), 'ABCD-EFGH');
  assert.equal(codes.normaliseBackup('o1l1-i0O0'), '0111-1000');
  assert.equal(codes.normaliseBackup('ABCD-EFG'), null);
  assert.equal(codes.normaliseBackup('ABCD-EFGU'), null);
  assert.notEqual(codes.backupHashOf('a'.repeat(24), 'ABCD-EFGH'), codes.backupHashOf('b'.repeat(24), 'ABCD-EFGH'));
});

test('lookup parsing: QR, backup, payment payloads, junk', () => {
  const token = codes.newToken();
  assert.deepEqual(codes.parseLookup(`dhr1.${token}`), { kind: 'qr', codeHash: codes.codeHashOf(token) });
  assert.equal(codes.parseLookup('dhp-abc12345').kind, 'payment');
  assert.equal(codes.parseLookup('https://checkout.paystack.com/x').kind, 'payment');
  assert.equal(codes.parseLookup('dhr1.short').kind, 'invalid');
  assert.equal(codes.parseLookup("'; DROP TABLE --").kind, 'invalid');
  assert.equal(codes.parseLookup('x'.repeat(1000)).kind, 'invalid');
  assert.equal(codes.parseLookup(undefined).kind, 'invalid');
});

test('code pepper is required outside tests', (t) => {
  const prev = { env: process.env.NODE_ENV, pep: process.env.PICKUP_CODE_PEPPER };
  t.after(() => { process.env.NODE_ENV = prev.env; if (prev.pep === undefined) delete process.env.PICKUP_CODE_PEPPER; else process.env.PICKUP_CODE_PEPPER = prev.pep; });
  process.env.NODE_ENV = 'production'; delete process.env.PICKUP_CODE_PEPPER;
  assert.throws(() => codes.codeHashOf('x'), (e) => e.code === 'PICKUP_CODES_NOT_CONFIGURED' && e.statusCode === 503);
});

test('payment provider: unconfigured → 503, live Paystack key refused, stub only in tests', () => {
  const is503 = (e) => e.statusCode === 503 && e.code === 'PAYMENT_PROVIDER_NOT_CONFIGURED';
  assert.throws(() => getProvider({}), is503);
  assert.throws(() => getProvider({ PICKUP_PAYMENT_PROVIDER: 'paystack', PAYSTACK_SECRET_KEY: 'sk_live_abc' }), is503);
  assert.throws(() => getProvider({ PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'production' }), is503);
  assert.equal(getProvider({ PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test' }).name, 'stub');
  assert.equal(getProvider({ PICKUP_PAYMENT_PROVIDER: 'paystack', PAYSTACK_SECRET_KEY: 'sk_test_abc' }).name, 'paystack');
});

test('POS promotion risk fails closed', () => {
  const productId = 'p'.repeat(24); const sp = 's'.repeat(24);
  const base = { tenant: { posSettings: {} }, productId, subProductId: sp, pricelistRules: [] };
  assert.equal(posPromotionRisk(base), false);
  assert.equal(posPromotionRisk({ ...base, pricelistRules: null }), true, 'unknown pricelist → risk');
  assert.equal(posPromotionRisk({ ...base, pricelistRules: [{ subProduct: null }] }), true, 'global price rule');
  assert.equal(posPromotionRisk({ ...base, pricelistRules: [{ subProduct: 'o'.repeat(24) }] }), false);
  const promo = (over) => ({ ...base, tenant: { posSettings: { promotions: [{ active: true, availableOn: { pos: true }, applyTo: {}, ...over }] } } });
  assert.equal(posPromotionRisk(promo({})), true);
  assert.equal(posPromotionRisk(promo({ applyTo: { categories: ['c'] } })), true, 'category scope → assume it applies');
  assert.equal(posPromotionRisk(promo({ applyTo: { products: ['other'] } })), false);
  assert.equal(posPromotionRisk(promo({ active: false })), false);
  assert.equal(posPromotionRisk(promo({ endDate: new Date(Date.now() - 1000) })), false);
  assert.equal(posPromotionRisk({ ...promo({}), tenant: { posSettings: { promotionsEnabled: false, promotions: [{ active: true }] } } }), false);
  assert.equal(posPromotionRisk({ ...base, tenant: { posSettings: { buyXGetY: [{ active: true, buyProducts: [productId] }] } } }), true);
});

async function start(t, flag) {
  const prev = process.env.PICKUP_FEATURE_ENABLED;
  process.env.PICKUP_FEATURE_ENABLED = flag;
  t.after(() => { if (prev === undefined) delete process.env.PICKUP_FEATURE_ENABLED; else process.env.PICKUP_FEATURE_ENABLED = prev; });
  const app = express();
  app.use(express.json());
  app.use('/api/pickup', require('../routes/pickupCustomer.routes'));
  app.use('/api/pos/pickup', require('../routes/pickupPos.routes'));
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  return async (method, path, auth) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: method === 'GET' ? undefined : '{}' });
    return { status: res.status, body: await res.json() };
  };
}

for (const flag of ['false', '1']) {
  test(`flag "${flag}": customer and POS pickup routes 404`, async (t) => {
    const call = await start(t, flag);
    for (const [m, p] of [['POST', '/api/pickup/eligibility'], ['GET', '/api/pickup/reservations/mine'], ['POST', '/api/pickup/reservations'],
      ['GET', '/api/pos/pickup/orders'], ['POST', '/api/pos/pickup/lookup'], ['POST', '/api/pos/pickup/orders/x/payment-link']]) {
      const r = await call(m, p);
      assert.equal(r.status, 404, p);
      assert.equal(r.body.code, 'NOT_FOUND');
    }
  });
}

test('flag on: POS routes refuse admin/tenant access tokens; customer routes refuse non-customers', async (t) => {
  const call = await start(t, 'true');
  for (const role of ['super_admin', 'admin', 'tenant_admin']) {
    const auth = `Bearer ${jwt.sign({ userId: String(ROLE_USERS[role]._id), role }, process.env.JWT_SECRET)}`;
    const r = await call('GET', '/api/pos/pickup/orders', auth);
    assert.equal(r.status, 401, role);
    assert.equal(r.body.code, 'POS_TOKEN_REQUIRED');
  }
  assert.equal((await call('GET', '/api/pos/pickup/orders')).body.code, 'POS_TOKEN_REQUIRED');
  for (const role of ['tenant_owner', 'tenant_admin', 'tenant_staff', 'super_admin']) {
    const auth = mockAuthUser(t, ROLE_USERS[role]);
    const r = await call('GET', '/api/pickup/reservations/mine', auth);
    assert.equal(r.status, 403, role);
    assert.equal(r.body.code, 'FORBIDDEN');
    t.mock.restoreAll();
  }
  assert.equal((await call('GET', '/api/pickup/reservations/mine')).status, 401);
});

test('H1: only failed/reversed are final failures; abandoned/in-flight stay pending', () => {
  const { mapGatewayStatus } = require('../services/pickup/paymentProvider');
  assert.equal(mapGatewayStatus('success'), 'success');
  for (const s of ['failed', 'reversed']) assert.equal(mapGatewayStatus(s), 'failed', s);
  for (const s of ['abandoned', 'ongoing', 'pending', 'processing', 'queued', undefined, 'something_new']) assert.equal(mapGatewayStatus(s), 'pending', String(s));
});

test('L4: assertStringQuery refuses repeated / nested params with 400', () => {
  const { assertStringQuery } = require('../services/pickup/errors');
  assert.deepEqual(assertStringQuery({ q: 'x', page: '2' }), { q: 'x', page: '2' });
  for (const bad of [{ status: ['a', 'b'] }, { tenantId: { $ne: 'x' } }]) {
    assert.throws(() => assertStringQuery(bad), (e) => e.statusCode === 400 && e.code === 'VALIDATION_ERROR');
  }
});
