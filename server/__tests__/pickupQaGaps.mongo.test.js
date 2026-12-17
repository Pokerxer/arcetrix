'use strict';
// Inspect & Pay at Pickup — QA gap cases from
// docs/superpowers/specs/2026-12-14-inspect-pay-pickup-design/06-acceptance-tests.md
// that pickupAcceptance/pickupFlow left PARTIAL or NOT COVERED:
//   C6-07 (route-level bad-signature dhp- webhook), C7-05 (enable with no
//   provider), C2-07 (no pickup/delivery mixing), X14 (revision vs old link),
//   X15 (revision refused on price), X24 (admin stock edit below a hold).
// LOCAL Mongo replica set only: PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port>.
// Stub payment provider; no gateway is called. The Paystack secret used for the
// webhook HMAC is a fake test-only string, never the real key. Fictional data.
// Test code only — no production code is touched by this file.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');

const explicit = process.env.PICKUP_TEST_MONGO_URI;
const HOST = explicit ? explicit.replace(/\/+$/, '') : null;
const skip = !HOST ? 'set PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (local replica set only)' : false;

const oid = () => new mongoose.Types.ObjectId();
const N = (n) => n * 100;
const FAKE_WEBHOOK_SECRET = 'sk_test_qa_gaps_fake_hmac_secret_not_a_real_key';
const id = {
  tenant: oid(), shopA: oid(), shopM: oid(), whA: oid(), whM: oid(),
  product: oid(), product4: oid(), sp: oid(), sp4: oid(), s75: oid(), sMag: oid(), s4: oid(),
  chidi: oid(), ada: oid(), c1: oid(), c2: oid(), c3: oid(), c4: oid(), c5: oid(), c6: oid(),
};

test('pickup QA gaps (local Mongo)', { skip, timeout: 180000 }, async (t) => {
  assert.match(HOST, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+$/, 'pickup DB tests only run against a local mongod');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  const env = { PICKUP_FEATURE_ENABLED: 'true', PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test', PAYSTACK_SECRET_KEY: FAKE_WEBHOOK_SECRET };
  const prev = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  await mongoose.connect(`${HOST}/drinks_pickup_qagaps_${process.pid}?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });
  const M = (name) => require(`../models/${name}`);
  for (const name of ['PickupReservation', 'PickupReservationEvent', 'PickupPaymentAttempt', 'PickupLedgerEntry', 'PickupSuspense', 'PickupVariant', 'PickupBranch', 'Order', 'InventoryMovement']) {
    await M(name).createIndexes();
  }
  const { stub } = require('../services/pickup/paymentProvider');
  const settlement = require('../services/pickup/settlement');
  stub.reset();

  // ── fixture: Harbourline Wines, Wuse 2 (on) + Maitama (set up, never enabled)
  const db = mongoose.connection.db;
  const shop = (_id, name, warehouse) => ({ _id, name, mode: 'retail', active: true, warehouse });
  await db.collection('tenants').insertOne({ _id: id.tenant, name: 'Harbourline Wines', status: 'approved', isActive: true, pickup: { enabled: true },
    posSettings: { shops: [shop(id.shopA, 'Wuse 2', id.whA), shop(id.shopM, 'Maitama', id.whM)] } });
  await db.collection('warehouses').insertMany([
    { _id: id.whA, tenant: id.tenant, name: 'Wuse 2', code: 'WU2', isActive: true },
    { _id: id.whM, tenant: id.tenant, name: 'Maitama', code: 'MTM', isActive: true },
  ]);
  await db.collection('products').insertMany([
    { _id: id.product, name: 'Harbourline Reserve Shiraz', type: 'wine' },
    { _id: id.product4, name: 'Harbourline Chenin', type: 'wine' },
  ]);
  await db.collection('subproducts').insertMany([
    { _id: id.sp, tenant: id.tenant, product: id.product, sku: 'HRS', status: 'active', sizes: [id.s75, id.sMag], baseSellingPrice: 20000 },
    { _id: id.sp4, tenant: id.tenant, product: id.product4, sku: 'HCH', status: 'active', sizes: [id.s4], baseSellingPrice: 20000 },
  ]);
  await db.collection('sizes').insertMany([
    { _id: id.s75, tenant: id.tenant, subproduct: id.sp, size: '75cl', displayName: '75cl', sellingPrice: 20000 },
    { _id: id.sMag, tenant: id.tenant, subproduct: id.sp, size: '1.5L', displayName: '1.5L Magnum', sellingPrice: 38000 },
    { _id: id.s4, tenant: id.tenant, subproduct: id.sp4, size: '75cl', displayName: '75cl', sellingPrice: 20000 },
  ]);
  await db.collection('warehousestocks').insertMany([
    { tenant: id.tenant, warehouse: id.whA, subProduct: id.sp, size: id.s75, currentQuantity: 20, reservedQuantity: 0 },
    { tenant: id.tenant, warehouse: id.whA, subProduct: id.sp, size: id.sMag, currentQuantity: 5, reservedQuantity: 0 },
    { tenant: id.tenant, warehouse: id.whA, subProduct: id.sp4, size: id.s4, currentQuantity: 20, reservedQuantity: 0 },
    { tenant: id.tenant, warehouse: id.whM, subProduct: id.sp, size: id.s75, currentQuantity: 20, reservedQuantity: 0 },
  ]);
  const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '00:00', close: '23:59' }));
  const branch = (shopId, warehouse, enabled) => ({ tenant: id.tenant, shopId: String(shopId), warehouse, enabled,
    address: { line1: '12 Fictional Cres', city: 'Abuja', state: 'FCT' }, addressVerifiedAt: new Date(), hours, instructions: 'Ask at the till', windowMinutes: 120 });
  await db.collection('pickupbranches').insertMany([branch(id.shopA, id.whA, true), branch(id.shopM, id.whM, false)]);
  const terms = { model: 'commission_pct', ratePct: 7.5, version: 1, vendorAcceptedAt: new Date(Date.now() - 864e5) };
  const variant = (shopId, sp, size) => ({ tenant: id.tenant, shopId: String(shopId), subProduct: sp, size, packQty: 1, approval: 'approved', agreement: terms, agreementHistory: [], shelf: {} });
  // V3 (magnum) is NOT approved anywhere: it is a delivery-only line (C2-07).
  await db.collection('pickupvariants').insertMany([variant(id.shopA, id.sp, id.s75), variant(id.shopA, id.sp4, id.s4), variant(id.shopM, id.sp, id.s75)]);
  await db.collection('warehouseaccessgrants').insertMany([
    { _id: 'g-chidi', tenant: id.tenant, warehouse: id.whA, subjectType: 'user', subject: id.chidi, actions: ['location:pos_sell'], registers: [] },
    { _id: 'g-chidi-m', tenant: id.tenant, warehouse: id.whM, subjectType: 'user', subject: id.chidi, actions: ['location:pos_sell'], registers: [] },
  ]);
  const user = (_id, role, tenant, firstName) => ({ _id, role, tenant, status: 'active', firstName, lastName: 'Test', email: `${firstName.toLowerCase()}@test.local` });
  await db.collection('users').insertMany([
    ...['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((k, i) => user(id[k], 'customer', null, `Cust${i + 1}`)),
    user(id.chidi, 'tenant_staff', id.tenant, 'Chidi'),
    user(id.ada, 'super_admin', null, 'Ada'),
  ]);
  await db.collection('possessions').insertOne({ tenant: id.tenant, shopId: String(id.shopA), shopName: 'Wuse 2', warehouse: id.whA, terminalType: 'retail',
    openedBy: id.chidi, activeCashier: id.chidi, status: 'open', openedAt: new Date() });
  const sign = (payload) => `Bearer ${jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' })}`;
  const tok = { ada: sign({ userId: String(id.ada), role: 'super_admin' }), chidi: sign({ type: 'pos', userId: String(id.chidi), tenantId: String(id.tenant) }) };
  for (const k of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) tok[k] = sign({ userId: String(id[k]), role: 'customer' });

  const app = express();
  // Same raw-body capture as the real server's global parser (signature checks need the exact bytes).
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }));
  app.use('/api/payments', require('../routes/payment.routes'));
  app.use('/api/admin/pickup', require('../routes/pickupAdmin.routes'));
  app.use('/api/pickup', require('../routes/pickupCustomer.routes'));
  app.use('/api/pos/pickup', require('../routes/pickupPos.routes'));
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, auth, body, headers = {}) => {
    const raw = typeof body === 'string' ? body : (body ? JSON.stringify(body) : undefined);
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}), ...headers }, body: raw });
    const text = await res.text();
    let parsed = null; try { parsed = JSON.parse(text); } catch { /* non-JSON */ }
    return { status: res.status, body: parsed || {}, text };
  };
  const ok = (r, label, status = 200) => { assert.equal(r.status, status, `${label}: ${r.text}`); return r.body.data; };
  const V1 = (quantity = 1) => ({ subProductId: String(id.sp), sizeId: String(id.s75), packQty: 1, quantity });
  const V3 = (quantity = 1) => ({ subProductId: String(id.sp), sizeId: String(id.sMag), packQty: 1, quantity });
  const V4 = (quantity = 1) => ({ subProductId: String(id.sp4), sizeId: String(id.s4), packQty: 1, quantity });
  const reserve = (who, items, extra = {}) => call('POST', '/api/pickup/reservations', tok[who], { tenantId: String(id.tenant), shopId: String(id.shopA), items, ...extra });
  const reserveOk = async (who, items) => ok(await reserve(who, items), `reserve ${who}`, 201);
  const posCall = (method, path, body) => call(method, `/api/pos/pickup${path}`, tok.chidi, body);
  const stockOf = (size = id.s75, wh = id.whA) => db.collection('warehousestocks').findOne({ warehouse: wh, size });
  const counts = async () => ({
    reservations: await M('PickupReservation').countDocuments({}),
    orders: await M('Order').countDocuments({}),
    moves: await db.collection('inventorymovements').countDocuments({}),
    ledger: await M('PickupLedgerEntry').countDocuments({}),
    attempts: await M('PickupPaymentAttempt').countDocuments({}),
    suspense: await M('PickupSuspense').countDocuments({}),
  });

  // ── C2-07: no mixing pickup and delivery in one order ────────────────────
  await t.test('C2-07: a delivery-only line cannot join a pickup order; delivery/cart fields are ignored; no Order is created', async () => {
    const before = await counts();
    // V3 has no pickup approval anywhere → it can only be delivered.
    for (const items of [[V1(), V3()], [V3(), V1()]]) {
      const r = await reserve('c1', items);
      assert.deepEqual([r.status, r.body.code], [422, 'PICKUP_NOT_ELIGIBLE'], r.text);
      const bad = r.body.ineligibleItems || r.body.details?.ineligibleItems;
      assert.ok(Array.isArray(bad) && bad.some((x) => x.index === items.findIndex((i) => i.sizeId === String(id.sMag))), `delivery-only line named: ${r.text}`);
    }
    // An explicit "delivery" flag on a line, a delivery address or a cart/order id never pulls a line into delivery or links an order.
    const R = ok(await reserve('c1', [{ ...V1(), fulfilment: 'delivery', deliveryOnly: true }], {
      fulfilment: 'delivery', deliveryAddress: { line1: '1 Elsewhere' }, orderId: String(oid()), cartId: String(oid()),
      items_delivery: [V3()],
    }), 'reserve with junk delivery fields', 201);
    assert.equal(R.items.length, 1, 'only the pickup line is reserved');
    const doc = await M('PickupReservation').findById(R.id).lean();
    for (const k of ['fulfilment', 'deliveryAddress', 'orderId', 'cartId', 'items_delivery', 'order']) assert.equal(doc[k], undefined, `${k} not stored`);
    assert.equal(doc.items.length, 1);
    assert.equal(doc.items[0].fulfilment, undefined);
    const after = await counts();
    assert.equal(after.orders, before.orders, 'no Order (delivery or sale) created');
    assert.equal(after.reservations, before.reservations + 1);
    ok(await call('POST', `/api/pickup/reservations/${R.id}/cancel`, tok.c1, { reason: 'changed_mind' }), 'cleanup');
  });

  // ── C6-07: unsigned / bad-signature dhp- webhook through the real route ──
  await t.test('C6-07: unsigned or bad-signature dhp- webhook on POST /api/payments/webhooks/paystack → 401, nothing settled or parked', async () => {
    const R = await reserveOk('c2', [V1(1)]);
    ok(await posCall('POST', `/orders/${R.id}/confirm`), 'confirm');
    const link = ok(await posCall('POST', `/orders/${R.id}/payment-link`, { channel: 'qr' }), 'link').attempt;
    // The gateway WOULD confirm this payment, so only the signature check stands between the request and a sale.
    stub.set(link.reference, { status: 'success', amountMinor: N(20000), currency: 'NGN' });
    const payload = JSON.stringify({ event: 'charge.success', data: { id: 1, reference: link.reference, status: 'success', amount: N(20000), currency: 'NGN', paid_at: new Date().toISOString(), channel: 'card' } });
    const goodSig = crypto.createHmac('sha512', FAKE_WEBHOOK_SECRET).update(payload).digest('hex');
    const wrongKeySig = crypto.createHmac('sha512', 'sk_test_some_other_secret').update(payload).digest('hex');
    const tamperedSig = crypto.createHmac('sha512', FAKE_WEBHOOK_SECRET).update(payload.replace(String(N(20000)), String(N(1)))).digest('hex');
    const before = await counts();
    const resBefore = await M('PickupReservation').findById(R.id).lean();
    for (const [label, headers] of [
      ['no signature', {}],
      ['empty signature', { 'x-paystack-signature': '' }],
      ['junk signature', { 'x-paystack-signature': 'not-hex' }],
      ['signed with another secret', { 'x-paystack-signature': wrongKeySig }],
      ['signature of different bytes', { 'x-paystack-signature': tamperedSig }],
      ['uppercase-flipped last nibble', { 'x-paystack-signature': goodSig.slice(0, -1) + (goodSig.endsWith('0') ? '1' : '0') }],
    ]) {
      const r = await call('POST', '/api/payments/webhooks/paystack', null, payload, headers);
      assert.equal(r.status, 401, `${label}: ${r.text}`);
      assert.notEqual(r.body.received, true, label);
    }
    assert.deepEqual(await counts(), before, 'no sale, movement, ledger, attempt or suspense row');
    const resAfter = await M('PickupReservation').findById(R.id).lean();
    assert.deepEqual([resAfter.state, resAfter.holdState, resAfter.saleRef ?? null], [resBefore.state, resBefore.holdState, resBefore.saleRef ?? null]);
    assert.equal((await M('PickupPaymentAttempt').findOne({ reference: link.reference }).lean()).state, 'pending', 'attempt still pending');
    // Positive control: the same bytes correctly signed DO reach pickup settlement,
    // which re-verifies with the provider and settles exactly once.
    const good = await call('POST', '/api/payments/webhooks/paystack', null, payload, { 'x-paystack-signature': goodSig });
    assert.equal(good.status, 200, good.text);
    assert.equal(good.body.received, true);
    const after = await counts();
    assert.deepEqual([after.orders - before.orders, after.suspense - before.suspense], [1, 0], 'control: signed webhook settled once, nothing parked');
    assert.equal((await M('PickupReservation').findById(R.id).lean()).state, 'paid');
    // replaying the signed webhook changes nothing
    assert.equal((await call('POST', '/api/payments/webhooks/paystack', null, payload, { 'x-paystack-signature': goodSig })).status, 200);
    assert.deepEqual(await counts(), after, 'replay is idempotent');
  });

  // ── C7-05: enable with the payment provider unset ────────────────────────
  await t.test('C7-05: POST …/enable with PICKUP_PAYMENT_PROVIDER unset (or a live key) → 409, payment_provider is the failing check, branch stays off', async () => {
    const path = `/api/admin/pickup/tenants/${id.tenant}/branches/${id.shopM}/enable`;
    const saved = { p: process.env.PICKUP_PAYMENT_PROVIDER, k: process.env.PAYSTACK_SECRET_KEY };
    try {
      for (const [label, provider, key] of [
        ['unset', undefined, FAKE_WEBHOOK_SECRET],
        ['unknown provider', 'korapay', FAKE_WEBHOOK_SECRET],
        ['paystack with a live key', 'paystack', 'sk_live_qa_fake'],
        ['paystack with no key', 'paystack', undefined],
      ]) {
        if (provider === undefined) delete process.env.PICKUP_PAYMENT_PROVIDER; else process.env.PICKUP_PAYMENT_PROVIDER = provider;
        if (key === undefined) delete process.env.PAYSTACK_SECRET_KEY; else process.env.PAYSTACK_SECRET_KEY = key;
        const r = await call('POST', path, tok.ada, { reason: 'QA C7-05' });
        assert.deepEqual([r.status, r.body.code], [409, 'BRANCH_CHECKS_FAILED'], `${label}: ${r.text}`);
        const checks = r.body.checks || r.body.details?.checks;
        assert.ok(Array.isArray(checks), `${label}: checks returned`);
        const failing = checks.filter((c) => !c.ok).map((c) => c.key);
        assert.ok(failing.includes('payment_provider'), `${label}: payment_provider fails (${failing})`);
        assert.equal(checks.find((c) => c.key === 'payment_provider').detail, 'Pickup payments are not configured on the server.');
        assert.equal((await M('PickupBranch').findOne({ shopId: String(id.shopM) }).lean()).enabled, false, `${label}: branch still off`);
      }
      // the refusals were audited as failures
      const AuditLog = M('AuditLog');
      const fails = await AuditLog.countDocuments({ action: 'PICKUP_BRANCH_ENABLE', result: 'failure' });
      assert.ok(fails >= 4, `audited failures: ${fails}`);
    } finally {
      if (saved.p === undefined) delete process.env.PICKUP_PAYMENT_PROVIDER; else process.env.PICKUP_PAYMENT_PROVIDER = saved.p;
      if (saved.k === undefined) delete process.env.PAYSTACK_SECRET_KEY; else process.env.PAYSTACK_SECRET_KEY = saved.k;
    }
    // Control: with the test provider configured, every other check already passes → enable succeeds.
    const r = await call('POST', path, tok.ada, { reason: 'QA C7-05 control' });
    assert.equal(r.status, 200, r.text);
    assert.equal((await M('PickupBranch').findOne({ shopId: String(id.shopM) }).lean()).enabled, true);
    ok(await call('POST', `/api/admin/pickup/tenants/${id.tenant}/branches/${id.shopM}/disable`, tok.ada, { reason: 'QA cleanup' }), 'cleanup');
  });

  // ── X15: revision refused on price (parity) ──────────────────────────────
  await t.test('X15: a quantity-reduce revision that fails the price/margin recheck is refused; the original order, total and hold stand', async () => {
    const R = await reserveOk('c3', [V4(3)]);
    ok(await posCall('POST', `/orders/${R.id}/confirm`), 'confirm');
    const held = (await stockOf(id.s4)).reservedQuantity;
    // In-store promo breaks the margin after confirmation.
    await M('PickupVariant').updateOne({ subProduct: id.sp4, size: id.s4, shopId: String(id.shopA) }, { $set: { shelf: {
      priceMinor: N(20000), source: 'pos_record', verifiedAt: new Date(), verifiedBy: id.ada, promoMinor: N(15000), promoEndsAt: new Date(Date.now() + 864e5),
    } } });
    const before = await counts();
    const r = await posCall('POST', `/orders/${R.id}/revisions`, { lines: [{ lineId: 'L1', quantity: 2 }] });
    assert.deepEqual([r.status, r.body.code], [422, 'REVISION_CHECK_FAILED'], r.text);
    const reasons = r.body.reasons || r.body.details?.reasons || [];
    assert.ok(reasons.some((x) => ['promotion_mismatch', 'above_shelf', 'margin_below_min'].includes(x)), `price reason given: ${r.text}`);
    const doc = await M('PickupReservation').findById(R.id).lean();
    assert.deepEqual([doc.state, doc.revision, doc.totalMinor, doc.pendingRevision ?? null, doc.items[0].quantity], ['confirmed_held', 1, N(60000), null, 3], 'original stands');
    assert.equal((await stockOf(id.s4)).reservedQuantity, held, 'hold unchanged');
    assert.deepEqual(await counts(), before, 'nothing charged or moved');
    assert.ok(!(await M('PickupReservationEvent').findOne({ reservation: R.id, action: 'revise_propose' })), 'no revision event');
    // Free cancellation is still available.
    assert.equal(ok(await posCall('POST', `/orders/${R.id}/cancel`, { reason: 'price_check_failed' }), 'free cancel').state, 'cancelled');
    assert.equal((await stockOf(id.s4)).reservedQuantity, held - 3, 'hold released');
    await M('PickupVariant').updateOne({ subProduct: id.sp4, size: id.s4, shopId: String(id.shopA) }, { $set: { shelf: {} } });
  });

  // ── X14: revision vs the old link ────────────────────────────────────────
  await t.test('X14: no revision while the old link is live; once it is confirmed dead the revision goes through, a late payment on the old link goes to reconciliation, the new link carries the new total', async (st) => {
    const R = await reserveOk('c4', [V1(3)]);
    ok(await posCall('POST', `/orders/${R.id}/confirm`), 'confirm');
    const old = ok(await posCall('POST', `/orders/${R.id}/payment-link`, { channel: 'qr' }), 'old link').attempt;
    assert.equal(old.amountMinor, N(60000));
    // 1) old link still pending at the gateway → revision refused, nothing changes
    const refused = await posCall('POST', `/orders/${R.id}/revisions`, { lines: [{ lineId: 'L1', quantity: 2 }] });
    assert.equal(refused.status, 409, refused.text);
    assert.ok(['PREVIOUS_ATTEMPT_UNCERTAIN', 'INVALID_STATE', 'PAYMENT_PENDING'].includes(refused.body.code), refused.text);
    let doc = await M('PickupReservation').findById(R.id).lean();
    assert.deepEqual([doc.revision, doc.totalMinor, doc.pendingRevision ?? null], [1, N(60000), null]);
    // 2) the gateway reports the old link failed → it is invalidated, revision proposed
    stub.set(old.reference, { status: 'failed' });
    const proposed = ok(await posCall('POST', `/orders/${R.id}/revisions`, { lines: [{ lineId: 'L1', quantity: 2 }] }), 'propose');
    assert.equal(proposed.pendingRevision.totalMinor, N(40000));
    const oldAtt = await M('PickupPaymentAttempt').findOne({ reference: old.reference }).lean();
    assert.ok(!['pending', 'uncertain'].includes(oldAtt.state), `old attempt closed before any new link (${oldAtt.state})`);
    assert.equal((await posCall('POST', `/orders/${R.id}/payment-link`, {})).body.code, 'REVISION_PENDING', 'no new link until the customer accepts');
    ok(await call('POST', `/api/pickup/reservations/${R.id}/revisions/2/accept`, tok.c4), 'accept');
    doc = await M('PickupReservation').findById(R.id).lean();
    assert.deepEqual([doc.revision, doc.totalMinor], [2, N(40000)]);
    // 3) the old link's money arrives late → reconciliation, no sale
    const before = await counts();
    stub.set(old.reference, { status: 'success', amountMinor: N(60000), currency: 'NGN' });
    const late = await settlement.settle('stub', old.reference);
    assert.equal(late.outcome, 'suspense', JSON.stringify(late));
    const sus = await M('PickupSuspense').findOne({ reference: old.reference }).lean();
    assert.ok(sus, 'old-link payment parked for reconciliation');
    const after = await counts();
    assert.deepEqual([after.orders, after.moves, after.ledger], [before.orders, before.moves, before.ledger], 'no sale from the old link');
    doc = await M('PickupReservation').findById(R.id).lean();
    assert.notEqual(doc.state, 'paid');
    // 4) handover blocked until a link for the NEW total is verified
    assert.notEqual((await posCall('POST', `/orders/${R.id}/handover`)).status, 200);
    const next = await posCall('POST', `/orders/${R.id}/payment-link`, {});
    st.diagnostic(`X14 new link after late old-link payment: ${next.status} ${next.body.code || ''}`);
    if (next.status === 200) {
      assert.equal(next.body.data.attempt.amountMinor, N(40000), 'new link = revised total');
      assert.notEqual(next.body.data.attempt.reference, old.reference);
    } else {
      // The open suspense row may block new links (PAYMENT_UNDER_REVIEW) — still safe: no handover, no sale.
      assert.equal(next.body.code, 'PAYMENT_UNDER_REVIEW', next.text);
    }
  });

  // ── X24: admin stock edit below the held quantity ────────────────────────
  await t.test('X24: the inventory stock-count adjustment refuses to go below held pickup stock; the hold survives and the order still pays out without oversell', async () => {
    const { postStockAdjustment } = require('../services/stockAdjustment');
    const R = await reserveOk('c5', [V1(4)]);
    ok(await posCall('POST', `/orders/${R.id}/confirm`), 'confirm');
    const s0 = await stockOf();
    assert.ok(s0.reservedQuantity >= 4);
    const input = (target, req) => ({ warehouseId: String(id.whA), subProductId: String(id.sp), sizeId: String(id.s75),
      targetQuantity: target, expectedQuantity: s0.currentQuantity, requestId: `qa-x24-${req}`, reason: 'QA X24 count' });
    await assert.rejects(postStockAdjustment(input(s0.reservedQuantity - 1, 'a'), id.ada, String(id.tenant)), /reserved/i, 'below the hold → refused');
    const s1 = await stockOf();
    assert.deepEqual([s1.currentQuantity, s1.reservedQuantity], [s0.currentQuantity, s0.reservedQuantity], 'nothing changed');
    // Lowering to exactly the held quantity is allowed: the hold is still fully covered.
    await postStockAdjustment(input(s0.reservedQuantity, 'b'), id.ada, String(id.tenant));
    const s2 = await stockOf();
    assert.deepEqual([s2.currentQuantity, s2.reservedQuantity], [s0.reservedQuantity, s0.reservedQuantity]);
    // Eligibility for new customers no longer offers V1 (0 free units), the held order still completes.
    const el = ok(await call('POST', '/api/pickup/eligibility', null, { items: [V1()] }), 'eligibility');
    assert.equal(el.eligible, false, 'no free stock → not offered to new customers');
    const link = ok(await posCall('POST', `/orders/${R.id}/payment-link`, {}), 'link').attempt;
    stub.set(link.reference, { status: 'success', amountMinor: N(80000), currency: 'NGN' });
    assert.equal((await settlement.settle('stub', link.reference)).outcome, 'settled');
    const s3 = await stockOf();
    assert.deepEqual([s3.currentQuantity, s3.reservedQuantity], [s2.currentQuantity - 4, s2.reservedQuantity - 4], 'hold converted, never negative');
    assert.ok(s3.currentQuantity >= 0 && s3.currentQuantity >= s3.reservedQuantity, 'no oversell');
  });
});
