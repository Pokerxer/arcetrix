'use strict';
// Inspect & Pay at Pickup — QA acceptance cases from
// docs/superpowers/specs/2026-12-14-inspect-pay-pickup-design/06-acceptance-tests.md
// that the existing pickup*.test.js files did not exercise. Each subtest is
// named after its case IDs. LOCAL Mongo replica set only (transactions):
// PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port>. Stub payment provider; no
// gateway is ever called. Fictional fixture (Harbourline Wines / Control Vendor).
// No production code is touched by this file.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');

const explicit = process.env.PICKUP_TEST_MONGO_URI;
const venue = process.env.DRINKSHARBOUR_VENUE_TEST_MONGO_URI;
const HOST = explicit ? explicit.replace(/\/+$/, '') : (venue ? venue.match(/^mongodb:\/\/[^/]+/)?.[0] : null);
const skip = !HOST ? 'set PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (local replica set only)' : false;

const oid = () => new mongoose.Types.ObjectId();
const N = (n) => n * 100;
const id = {
  tenant: oid(), other: oid(), shopA: oid(), shopB: oid(), shopC: oid(), whA: oid(), whB: oid(), whC: oid(),
  product: oid(), product4: oid(), sp: oid(), sp4: oid(), s75: oid(), sMag: oid(), s4: oid(),
  chidi: oid(), gina: oid(), dayo: oid(), efe: oid(), ada: oid(), bola: oid(),
  c1: oid(), c2: oid(), c3: oid(), c4: oid(), c5: oid(), c6: oid(), c7: oid(),
};

test('pickup acceptance (local Mongo)', { skip, timeout: 180000 }, async (t) => {
  assert.match(HOST, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+$/, 'pickup DB tests only run against a local mongod');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  const env = { PICKUP_FEATURE_ENABLED: 'true', PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test' };
  const prev = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  await mongoose.connect(`${HOST}/drinks_pickup_accept_${process.pid}?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });
  const M = (name) => require(`../models/${name}`);
  for (const name of ['PickupReservation', 'PickupReservationEvent', 'PickupPaymentAttempt', 'PickupLedgerEntry', 'PickupSuspense', 'PickupVariant', 'PickupBranch', 'Order']) {
    await M(name).createIndexes();
  }
  const { stub } = require('../services/pickup/paymentProvider');
  const settlement = require('../services/pickup/settlement');
  const { runExpiry } = require('../services/pickup/expiry');
  stub.reset();

  // ── fixture ──────────────────────────────────────────────────────────────
  // V1 = 75cl single, V2 = 75cl 6-pack, V3 = 1.5L magnum (same product);
  // V4 = a second product, approved at Wuse 2 (C3-05).
  const db = mongoose.connection.db;
  const shop = (_id, name, warehouse) => ({ _id, name, mode: 'retail', active: true, warehouse });
  await db.collection('tenants').insertMany([
    { _id: id.tenant, name: 'Harbourline Wines', status: 'approved', isActive: true, pickup: { enabled: true },
      posSettings: { shops: [shop(id.shopA, 'Wuse 2', id.whA), shop(id.shopB, 'Garki', id.whB)] } },
    { _id: id.other, name: 'Control Vendor', status: 'approved', isActive: true, pickup: { enabled: true },
      posSettings: { shops: [shop(id.shopC, 'Control Shop', id.whC)] } },
  ]);
  await db.collection('warehouses').insertMany([
    { _id: id.whA, tenant: id.tenant, name: 'Wuse 2', code: 'WU2', isActive: true },
    { _id: id.whB, tenant: id.tenant, name: 'Garki', code: 'GRK', isActive: true },
    { _id: id.whC, tenant: id.other, name: 'Control', code: 'CTL', isActive: true },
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
    { tenant: id.tenant, warehouse: id.whB, subProduct: id.sp, size: id.s75, currentQuantity: 20, reservedQuantity: 0 },
  ]);
  const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '00:00', close: '23:59' }));
  const branch = (shopId, warehouse) => ({ tenant: id.tenant, shopId: String(shopId), warehouse, enabled: true,
    address: { line1: '12 Fictional Cres', city: 'Abuja', state: 'FCT' }, addressVerifiedAt: new Date(), hours, instructions: 'Ask at the till', windowMinutes: 120 });
  // C2-03: Garki is enabled too, but nothing is approved there.
  await db.collection('pickupbranches').insertMany([branch(id.shopA, id.whA), branch(id.shopB, id.whB)]);
  const terms = { model: 'commission_pct', ratePct: 7.5, version: 1, vendorAcceptedAt: new Date(Date.now() - 864e5) };
  await db.collection('pickupvariants').insertMany([
    { tenant: id.tenant, shopId: String(id.shopA), subProduct: id.sp, size: id.s75, packQty: 1, approval: 'approved', agreement: terms, agreementHistory: [], shelf: {} },
    { tenant: id.tenant, shopId: String(id.shopA), subProduct: id.sp4, size: id.s4, packQty: 1, approval: 'approved', agreement: terms, agreementHistory: [], shelf: {} },
  ]);
  const grant = (gid, user, wh) => ({ _id: gid, tenant: id.tenant, warehouse: wh, subjectType: 'user', subject: user, actions: ['location:pos_sell'], registers: [] });
  await db.collection('warehouseaccessgrants').insertMany([grant('g-chidi', id.chidi, id.whA), grant('g-gina', id.gina, id.whA), grant('g-dayo', id.dayo, id.whB)]);
  const user = (_id, role, tenant, firstName, lastName) => ({ _id, role, tenant, status: 'active', firstName, lastName, email: `${firstName.toLowerCase()}@test.local` });
  await db.collection('users').insertMany([
    ...['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'].map((k, i) => user(id[k], 'customer', null, `Cust${i + 1}`, 'Surname')),
    user(id.chidi, 'tenant_staff', id.tenant, 'Chidi', 'Eze'),
    user(id.gina, 'tenant_staff', id.tenant, 'Gina', 'Uche'),
    user(id.dayo, 'tenant_staff', id.tenant, 'Dayo', 'Bello'),
    user(id.bola, 'tenant_admin', id.tenant, 'Bola', 'Ade'),
    user(id.ada, 'super_admin', null, 'Ada', 'Admin'),
    user(id.efe, 'tenant_owner', id.other, 'Efe', 'Obi'),
  ]);
  const session = (who, tenant, shopId, wh) => ({ tenant, shopId: String(shopId), shopName: 'x', warehouse: wh, terminalType: 'retail', openedBy: who, activeCashier: who, status: 'open', openedAt: new Date() });
  await db.collection('possessions').insertMany([
    session(id.chidi, id.tenant, id.shopA, id.whA), session(id.gina, id.tenant, id.shopA, id.whA),
    session(id.dayo, id.tenant, id.shopB, id.whB), session(id.efe, id.other, id.shopC, id.whC),
  ]);
  const sign = (payload) => `Bearer ${jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' })}`;
  const tok = {
    ada: sign({ userId: String(id.ada), role: 'super_admin' }),
    bola: sign({ userId: String(id.bola), role: 'tenant_admin' }),
  };
  for (const k of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) tok[k] = sign({ userId: String(id[k]), role: 'customer' });
  const pos = (u, tenant) => sign({ type: 'pos', userId: String(u), tenantId: String(tenant) });
  tok.chidi = pos(id.chidi, id.tenant); tok.gina = pos(id.gina, id.tenant); tok.dayo = pos(id.dayo, id.tenant); tok.efe = pos(id.efe, id.other);

  const app = express();
  app.use(express.json());
  app.use('/api/admin/pickup', require('../routes/pickupAdmin.routes'));
  app.use('/api/pickup', require('../routes/pickupCustomer.routes'));
  app.use('/api/pos/pickup', require('../routes/pickupPos.routes'));
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, auth, body) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let parsed = null; try { parsed = JSON.parse(text); } catch { /* non-JSON */ }
    return { status: res.status, body: parsed || {}, text };
  };
  const ok = (r, label, status = 200) => { assert.equal(r.status, status, `${label}: ${r.text}`); return r.body.data; };
  const V1 = (quantity = 1) => ({ subProductId: String(id.sp), sizeId: String(id.s75), packQty: 1, quantity });
  const V2 = (quantity = 1) => ({ subProductId: String(id.sp), sizeId: String(id.s75), packQty: 6, quantity });
  const V3 = (quantity = 1) => ({ subProductId: String(id.sp), sizeId: String(id.sMag), packQty: 1, quantity });
  const V4 = (quantity = 1) => ({ subProductId: String(id.sp4), sizeId: String(id.s4), packQty: 1, quantity });
  const eligibility = async (items) => ok(await call('POST', '/api/pickup/eligibility', null, { items }), 'eligibility');
  const reserve = async (who, items, shopId = id.shopA) => call('POST', '/api/pickup/reservations', tok[who], { tenantId: String(id.tenant), shopId: String(shopId), items });
  const reserveOk = async (who, items) => ok(await reserve(who, items), `reserve ${who}`, 201);
  const stockOf = async (size = id.s75, wh = id.whA) => db.collection('warehousestocks').findOne({ warehouse: wh, size });
  const counts = async () => ({
    orders: await M('Order').countDocuments({ pickupReservation: { $exists: true } }),
    moves: await db.collection('inventorymovements').countDocuments({}),
    commissions: await M('PickupLedgerEntry').countDocuments({ kind: 'dh_commission' }),
    ledger: await M('PickupLedgerEntry').countDocuments({}),
    attempts: await M('PickupPaymentAttempt').countDocuments({}),
  });
  const posCall = (who, method, path, body) => call(method, `/api/pos/pickup${path}`, tok[who], body);
  const payAndSettle = async (who, rid, amount) => {
    const link = ok(await posCall(who, 'POST', `/orders/${rid}/payment-link`, { channel: 'qr' }), 'link').attempt;
    stub.set(link.reference, { status: 'success', amountMinor: amount, currency: 'NGN' });
    const out = await settlement.settle('stub', link.reference);
    assert.equal(out.outcome, 'settled');
    return link;
  };

  // ── C2: one approval never spreads ───────────────────────────────────────
  await t.test('C2-01 / C2-03: V1 is offered at Wuse 2 only; enabled Garki with nothing approved stays ineligible', async () => {
    const el = await eligibility([V1()]);
    assert.equal(el.eligible, true);
    assert.deepEqual(el.branches.map((b) => b.shopId), [String(id.shopA)], 'Garki never offered');
    const r = await reserve('c1', [V1()], id.shopB);
    assert.deepEqual([r.status, r.body.code], [422, 'PICKUP_NOT_ELIGIBLE']);
    assert.equal(await M('PickupReservation').countDocuments({}), 0);
  });

  await t.test('C2-02: the 6-pack (V2) and the magnum (V3) are not offered; V1 still is', async () => {
    for (const items of [[V2()], [V3()]]) {
      const el = await eligibility(items);
      assert.deepEqual([el.eligible, el.branches.length], [false, 0], JSON.stringify(items));
      assert.deepEqual(el.ineligibleItems, [{ index: 0, reason: 'not_available' }]);
    }
    assert.equal((await eligibility([V1()])).eligible, true);
    assert.equal((await reserve('c1', [V3()])).body.code, 'PICKUP_NOT_ELIGIBLE');
  });

  await t.test('C2-06: a basket with V1 + V3 is not offered (one branch must fulfil the whole basket)', async () => {
    const el = await eligibility([V1(), V3()]);
    assert.deepEqual([el.eligible, el.branches.length], [false, 0]);
    const r = await reserve('c1', [V1(), V3()]);
    assert.equal(r.status, 422);
    assert.equal(r.body.code, 'PICKUP_NOT_ELIGIBLE');
  });

  // ── C4: reserve, inspect, decline without paying ─────────────────────────
  await t.test('C4-05 / X05 / X16: confirm → scan → customer declines → cashier cancels; hold released, nothing charged', async () => {
    const before = await counts();
    const R = await reserveOk('c1', [V1(2)]);
    ok(await posCall('chidi', 'POST', `/orders/${R.id}/confirm`), 'confirm');
    assert.equal((await stockOf()).reservedQuantity, 2);
    const code = ok(await call('POST', `/api/pickup/reservations/${R.id}/code`, tok.c1), 'code');
    const scan = ok(await posCall('chidi', 'POST', '/lookup', { code: code.qrPayload }), 'scan');
    assert.equal(scan.reservation.state, 'confirmed_held');
    const cancelled = ok(await posCall('chidi', 'POST', `/orders/${R.id}/cancel`, { reason: 'customer_declined' }), 'cancel');
    assert.equal(cancelled.state, 'cancelled');
    const s = await stockOf();
    assert.deepEqual([s.reservedQuantity, s.currentQuantity], [0, 20], 'hold released, on-hand unchanged');
    assert.deepEqual(await counts(), before, 'no sale, movement, ledger entry or payment attempt');
    const doc = await M('PickupReservation').findById(R.id).lean();
    assert.deepEqual([doc.cancelReason, doc.holdState], ['customer_declined', 'released']);
    assert.ok(await M('PickupReservationEvent').findOne({ reservation: R.id, action: 'cancel', to: 'cancelled' }), 'audit event');
    assert.equal(ok(await call('GET', `/api/pickup/reservations/${R.id}`, tok.c1), 'customer view').state, 'cancelled');
    // X05: scanning a cancelled reservation's code shows the cancelled state, read-only
    const again = ok(await posCall('chidi', 'POST', '/lookup', { code: code.qrPayload }), 'scan cancelled');
    assert.equal(again.reservation.state, 'cancelled');
    assert.equal((await posCall('chidi', 'POST', `/orders/${R.id}/handover`)).body.code, 'INVALID_STATE');
    assert.equal((await posCall('chidi', 'POST', `/orders/${R.id}/payment-link`, {})).body.code, 'INVALID_STATE');
  });

  await t.test('C4-06: cashier declines with a reason — reason stored, no hold placed, event logged', async () => {
    const R = await reserveOk('c2', [V1(1)]);
    const declined = ok(await posCall('chidi', 'POST', `/orders/${R.id}/decline`, { reason: 'damaged_stock' }), 'decline');
    assert.equal(declined.state, 'declined');
    const doc = await M('PickupReservation').findById(R.id).lean();
    assert.equal(doc.declineReason, 'damaged_stock');
    assert.equal((await stockOf()).reservedQuantity, 0);
    assert.ok(await M('PickupReservationEvent').findOne({ reservation: R.id, action: 'decline', reason: 'damaged_stock' }));
    assert.equal(ok(await call('GET', `/api/pickup/reservations/${R.id}`, tok.c2), 'customer view').state, 'declined');
  });

  // ── P: negative permissions on the POS + admin routes ────────────────────
  await t.test('P01–P05 / P07 / P13: cashier POS token cannot reach admin writes; "paid" body fields are ignored; no override/mark-paid route', async () => {
    const before = await M('PickupBranch').findOne({ shopId: String(id.shopA) }).lean();
    const T = `/api/admin/pickup/tenants/${id.tenant}`;
    const key = `${id.sp}:${id.s75}:1`;
    for (const [m, path, body] of [
      ['PUT', `${T}/vendor`, { enabled: false, reason: 'x' }],
      ['POST', `${T}/branches/${id.shopA}/disable`, { reason: 'x' }],
      ['PUT', `${T}/branches/${id.shopA}/variants/${key}/approval`, { status: 'paused', reason: 'x' }],
      ['PUT', `${T}/branches/${id.shopA}/variants/${key}/pricing`, { model: 'commission_pct', ratePct: 1, vendorAcceptedAt: new Date().toISOString(), reason: 'x' }],
    ]) {
      for (const who of ['chidi', 'bola']) {
        const r = await call(m, path, tok[who], body);
        assert.ok([401, 403].includes(r.status), `${who} ${m} ${path} → ${r.status}`);
        assert.notEqual(r.body.success, true);
      }
    }
    const after = await M('PickupBranch').findOne({ shopId: String(id.shopA) }).lean();
    assert.equal(after.enabled, before.enabled);
    assert.equal((await M('PickupVariant').findOne({ subProduct: id.sp, size: id.s75 }).lean()).approval, 'approved');
    // P04: "paid" fields on ordinary POS writes never move the state
    const R = await reserveOk('c2', [V1(1)]);
    const conf = ok(await posCall('chidi', 'POST', `/orders/${R.id}/confirm`, { state: 'paid', status: 'paid', paymentVerified: true, totalMinor: 1 }), 'confirm with junk');
    assert.deepEqual([conf.state, conf.totalMinor], ['confirmed_held', N(20000)]);
    assert.equal((await posCall('chidi', 'POST', `/orders/${R.id}/handover`, { status: 'paid', paymentVerified: true })).body.code, 'INVALID_STATE');
    // P04/P05/P07/P13/C6-08: no mark-paid / verify-with-body / eligibility override endpoint for anyone
    for (const [who, path] of [['chidi', `/orders/${R.id}/mark-paid`], ['chidi', `/orders/${R.id}/verify`], ['chidi', `/orders/${R.id}/eligibility-override`], ['chidi', `/orders/${R.id}/payment-status`]]) {
      assert.equal((await posCall(who, 'POST', path, { status: 'paid', paymentVerified: true })).status, 404, path);
    }
    for (const who of ['ada', 'bola']) {
      assert.equal((await call('POST', `/api/admin/pickup/reservations/${R.id}/mark-paid`, tok[who], { reason: 'x' })).status, who === 'ada' ? 404 : 403);
    }
    assert.equal((await M('PickupReservation').findById(R.id).lean()).state, 'confirmed_held');
    ok(await posCall('chidi', 'POST', `/orders/${R.id}/cancel`, { reason: 'test cleanup' }), 'cleanup');
  });

  await t.test('P08 / P09: other-branch and other-tenant cashiers get 404 on every write by ID', async () => {
    const R = await reserveOk('c2', [V1(1)]);
    for (const who of ['dayo', 'efe']) {
      for (const [m, path, body] of [['POST', `/orders/${R.id}/confirm`], ['POST', `/orders/${R.id}/decline`, { reason: 'out_of_stock' }],
        ['POST', `/orders/${R.id}/payment-link`, {}], ['GET', `/orders/${R.id}/payment-status`], ['POST', `/orders/${R.id}/cancel`, { reason: 'x' }],
        ['POST', `/orders/${R.id}/revisions`, { lines: [{ lineId: 'L1', quantity: 1 }] }], ['POST', `/orders/${R.id}/handover`]]) {
        const r = await posCall(who, m, path, body);
        assert.equal(r.status, 404, `${who} ${m} ${path}`);
        assert.ok(!/Harbourline|Cust2|DH-PU/.test(r.text), `${who} ${path} leaks nothing`);
      }
      const q = ok(await posCall(who, 'GET', '/orders?tab=needs_confirmation'), 'queue');
      assert.ok(!q.orders.some((o) => o.id === R.id), `${who} queue excludes Wuse 2`);
    }
    assert.equal((await M('PickupReservation').findById(R.id).lean()).state, 'reserved_unconfirmed');
    ok(await posCall('chidi', 'POST', `/orders/${R.id}/decline`, { reason: 'shop_closing' }), 'cleanup');
  });

  await t.test('P10: query tampering (?tenant=, ?tenantId=, ?filters=, ?shopId=) never widens the cashier scope', async () => {
    const R = await reserveOk('c3', [V1(1)]);
    for (const qs of [`tenant=${id.other}`, `tenantId=${id.other}`, 'filters=%7B%7D', `filters=${encodeURIComponent(JSON.stringify({ shopId: String(id.shopB) }))}`]) {
      const own = ok(await posCall('chidi', 'GET', `/orders?tab=needs_confirmation&${qs}`), qs);
      assert.ok(own.orders.some((o) => o.id === R.id), `chidi still sees Wuse 2 (${qs})`);
      const garki = ok(await posCall('dayo', 'GET', `/orders?tab=needs_confirmation&${qs}`), qs);
      assert.equal(garki.orders.length, 0, `dayo still sees only Garki (${qs})`);
    }
    assert.equal((await posCall('dayo', 'GET', `/orders?tab=needs_confirmation&shopId=${id.shopA}`)).body.code, 'SHOP_MISMATCH');
    ok(await posCall('chidi', 'POST', `/orders/${R.id}/decline`, { reason: 'shop_closing' }), 'cleanup');
  });

  await t.test('P11: guest and customer tokens cannot use POS endpoints', async () => {
    for (const auth of [null, tok.c1]) {
      for (const [m, path] of [['GET', '/orders'], ['POST', '/lookup']]) {
        const r = await call(m, `/api/pos/pickup${path}`, auth, m === 'POST' ? { code: 'ABCD-EFGH' } : undefined);
        assert.equal(r.status, 401, `${auth ? 'customer' : 'guest'} ${path}`);
        assert.equal(r.body.code, 'POS_TOKEN_REQUIRED');
      }
    }
  });

  // ── C3: dynamic ineligibility hides new pickup only; existing orders stay ─
  let RC3;
  await t.test('C3-05 / C3-06: V1 turns ineligible (in-store promo breaks the margin) → V4 still offered, vendor/branch stay On, confirmed V1 order still visible', async () => {
    RC3 = await reserveOk('c3', [V1(1)]);
    ok(await posCall('chidi', 'POST', `/orders/${RC3.id}/confirm`), 'confirm');
    const held = (await stockOf()).reservedQuantity;
    await M('PickupVariant').updateOne({ subProduct: id.sp, size: id.s75, shopId: String(id.shopA) }, { $set: { shelf: {
      priceMinor: N(20000), source: 'pos_record', verifiedAt: new Date(), verifiedBy: id.ada, promoMinor: N(15000), promoEndsAt: new Date(Date.now() + 864e5),
    } } });
    assert.equal((await eligibility([V1()])).eligible, false, 'V1 hidden for new customers');
    const el4 = await eligibility([V4()]);
    assert.deepEqual(el4.branches.map((b) => [b.shopId, b.totalMinor]), [[String(id.shopA), N(20000)]], 'V4 still offered');
    const ov = ok(await call('GET', `/api/admin/pickup/tenants/${id.tenant}`, tok.ada), 'overview');
    assert.equal(ov.vendor.enabled, true);
    assert.equal(ov.branches.find((b) => b.shopId === String(id.shopA)).state, 'on');
    const row = ok(await call('GET', `/api/admin/pickup/tenants/${id.tenant}/branches/${id.shopA}/variants?limit=50`, tok.ada), 'variants')
      .rows.find((x) => x.variantKey === `${id.sp}:${id.s75}:1`);
    assert.deepEqual([row.approval, row.eligible, row.reasons], ['approved', false, ['margin_below_min']], 'C3-07 data: approval and eligibility are separate');
    // C3-06: existing order unchanged and visible to cashier + customer
    assert.equal(ok(await posCall('chidi', 'GET', `/orders/${RC3.id}`), 'pos detail').state, 'confirmed_held');
    assert.ok(ok(await posCall('chidi', 'GET', '/orders?tab=ready'), 'ready tab').orders.some((o) => o.id === RC3.id));
    assert.equal(ok(await call('GET', `/api/pickup/reservations/${RC3.id}`, tok.c3), 'customer').state, 'confirmed_held');
    assert.equal((await stockOf()).reservedQuantity, held, 'hold untouched');
  });

  await t.test('C3-09: at the counter the recheck fails → no charge, reasons explained, free cancellation', async () => {
    const before = await counts();
    const r = await posCall('chidi', 'POST', `/orders/${RC3.id}/payment-link`, { channel: 'qr' });
    assert.deepEqual([r.status, r.body.code], [422, 'PRICE_CHECK_FAILED']);
    assert.ok(Array.isArray(r.body.reasons) && r.body.reasons.length > 0, `reasons: ${r.text}`);
    assert.deepEqual(await counts(), before, 'no payment attempt, sale or ledger entry');
    assert.equal(ok(await posCall('chidi', 'POST', `/orders/${RC3.id}/cancel`, { reason: 'price_check_failed' }), 'free cancel').state, 'cancelled');
    assert.deepEqual(await counts(), before);
    // restore V1 shelf for later cases
    await M('PickupVariant').updateOne({ subProduct: id.sp, size: id.s75, shopId: String(id.shopA) }, { $set: { shelf: {} } });
    assert.equal((await eligibility([V1()])).eligible, true);
  });

  await t.test('C3-10: shelf price rose after confirmation → the charge equals the confirmed total, never raised', async () => {
    const R = await reserveOk('c4', [V4(1)]);
    ok(await posCall('gina', 'POST', `/orders/${R.id}/confirm`), 'confirm');
    await db.collection('sizes').updateOne({ _id: id.s4 }, { $set: { sellingPrice: 25000 } });
    await db.collection('subproducts').updateOne({ _id: id.sp4 }, { $set: { baseSellingPrice: 25000 } });
    const link = ok(await posCall('gina', 'POST', `/orders/${R.id}/payment-link`, { channel: 'qr' }), 'link').attempt;
    assert.equal(link.amountMinor, N(20000));
    assert.equal(link.amountMinor, R.totalMinor);
    const el = await eligibility([V4()]);
    assert.equal(el.branches[0].totalMinor, N(25000), 'new customers get the new shelf price (commission model: P = shelf); the confirmed order keeps its pinned total');
    await db.collection('sizes').updateOne({ _id: id.s4 }, { $set: { sellingPrice: 20000 } });
    await db.collection('subproducts').updateOne({ _id: id.sp4 }, { $set: { baseSellingPrice: 20000 } });
    stub.set(link.reference, { status: 'failed' });
    ok(await posCall('gina', 'GET', `/orders/${R.id}/payment-status`), 'fail link');
    ok(await posCall('gina', 'POST', `/orders/${R.id}/cancel`, { reason: 'test cleanup' }), 'cleanup');
  });

  await t.test('C3-08: shelf price DROPPED after confirmation (margin still OK) → lower total offered, customer accepts, link charges the lower total', async () => {
    const R = await reserveOk('c4', [V4(1)]);
    ok(await posCall('gina', 'POST', `/orders/${R.id}/confirm`), 'confirm');
    await db.collection('sizes').updateOne({ _id: id.s4 }, { $set: { sellingPrice: 19500 } });
    await db.collection('subproducts').updateOne({ _id: id.sp4 }, { $set: { baseSellingPrice: 19500 } });
    const before = await counts();
    const r = await posCall('gina', 'POST', `/orders/${R.id}/payment-link`, { channel: 'qr' });
    assert.deepEqual([r.status, r.body.code, r.body.priceLowered, r.body.previousTotalMinor, r.body.totalMinor], [409, 'REVISION_PENDING', true, N(20000), N(19500)], r.text);
    assert.deepEqual(await counts(), before, 'no attempt, sale or ledger entry before the customer accepts');
    const mine = ok(await call('GET', `/api/pickup/reservations/${R.id}`, tok.c4), 'customer view');
    assert.deepEqual([mine.pendingRevision.totalMinor, mine.pendingRevision.reason], [N(19500), 'price_lowered']);
    const accepted = ok(await call('POST', `/api/pickup/reservations/${R.id}/revisions/${mine.pendingRevision.revision}/accept`, tok.c4), 'accept');
    assert.equal(accepted.totalMinor, N(19500));
    const link = ok(await posCall('gina', 'POST', `/orders/${R.id}/payment-link`, { channel: 'qr' }), 'link').attempt;
    assert.equal(link.amountMinor, N(19500), 'charged the lower total, never the old one');
    await db.collection('sizes').updateOne({ _id: id.s4 }, { $set: { sellingPrice: 20000 } });
    await db.collection('subproducts').updateOne({ _id: id.sp4 }, { $set: { baseSellingPrice: 20000 } });
    stub.set(link.reference, { status: 'failed' });
    ok(await posCall('gina', 'GET', `/orders/${R.id}/payment-status`), 'fail link');
    ok(await posCall('gina', 'POST', `/orders/${R.id}/cancel`, { reason: 'test cleanup' }), 'cleanup');
  });

  // ── C6 / X12: currency mismatch → reconciliation, no sale ────────────────
  await t.test('C6-05 / X12: provider reports USD for an NGN attempt → not verified, suspense mismatch, no sale, handover blocked', async () => {
    const R = await reserveOk('c4', [V1(1)]);
    ok(await posCall('gina', 'POST', `/orders/${R.id}/confirm`), 'confirm');
    const link = ok(await posCall('gina', 'POST', `/orders/${R.id}/payment-link`, {}), 'link').attempt;
    const before = await counts();
    stub.set(link.reference, { status: 'success', amountMinor: N(20000), currency: 'USD' });
    assert.equal((await settlement.settle('stub', link.reference)).outcome, 'suspense');
    const st = ok(await posCall('gina', 'GET', `/orders/${R.id}/payment-status`), 'status');
    assert.deepEqual([st.state, st.reservationState, st.sale], ['mismatch', 'awaiting_payment', null]);
    assert.equal(st.suspense[0].kind, 'mismatch');
    assert.equal(st.suspense[0].currency, 'USD');
    const after = await counts();
    assert.deepEqual([after.orders, after.moves, after.commissions], [before.orders, before.moves, before.commissions]);
    assert.equal((await posCall('gina', 'POST', `/orders/${R.id}/handover`)).body.code, 'INVALID_STATE');
  });

  // ── X17 / X02: unpaid no-show expires, hold released, scan shows expired ─
  await t.test('X17 / X02: confirmed, unpaid, window + grace passed → expired_unpaid, hold released, code scan shows expired', async () => {
    const R = await reserveOk('c5', [V1(2)]);
    ok(await posCall('gina', 'POST', `/orders/${R.id}/confirm`), 'confirm');
    const code = ok(await call('POST', `/api/pickup/reservations/${R.id}/code`, tok.c5), 'code');
    const held = (await stockOf()).reservedQuantity;
    await M('PickupReservation').updateOne({ _id: R.id }, { $set: { holdExpiresAt: new Date(Date.now() - 60000) } });
    await runExpiry();
    assert.equal((await M('PickupReservation').findById(R.id).lean()).state, 'expired_unpaid');
    assert.equal((await stockOf()).reservedQuantity, held - 2, 'hold released once');
    await runExpiry();
    assert.equal((await stockOf()).reservedQuantity, held - 2, 'a second sweep releases nothing more');
    const scan = ok(await posCall('gina', 'POST', '/lookup', { code: code.qrPayload }), 'scan expired');
    assert.equal(scan.reservation.state, 'expired_unpaid');
    assert.ok(ok(await posCall('gina', 'GET', '/orders?tab=history'), 'history').orders.some((o) => o.id === R.id), 'moved to History');
    assert.equal((await posCall('gina', 'POST', `/orders/${R.id}/handover`)).body.code, 'INVALID_STATE');
  });

  // ── C8 / X19 / X20: disabling stops new reservations only ────────────────
  let Runpaid; let Rpaid;
  await t.test('C8-02 / C8-03 / X20: branch disabled → no option, POST refused; unpaid and paid orders stay visible and can finish', async () => {
    Runpaid = await reserveOk('c6', [V4(1)]);
    ok(await posCall('chidi', 'POST', `/orders/${Runpaid.id}/confirm`), 'confirm unpaid');
    Rpaid = await reserveOk('c7', [V4(1)]);
    ok(await posCall('chidi', 'POST', `/orders/${Rpaid.id}/confirm`), 'confirm paid');
    await payAndSettle('chidi', Rpaid.id, N(20000));
    const off = ok(await call('POST', `/api/admin/pickup/tenants/${id.tenant}/branches/${id.shopA}/disable`, tok.ada, { reason: 'Vendor asked to pause' }), 'disable');
    assert.equal(off.branch.state, 'off');
    // C8-02
    assert.deepEqual([(await eligibility([V4()])).eligible, (await eligibility([V1()])).branches.length], [false, 0]);
    const refused = await reserve('c6', [V4(1)]);
    assert.equal(refused.status, 422);
    assert.equal(refused.body.code, 'PICKUP_NOT_ELIGIBLE');
    // C8-03: both visible in the POS queue and customer accounts
    assert.ok(ok(await posCall('chidi', 'GET', '/orders?tab=ready'), 'ready').orders.some((o) => o.id === Runpaid.id));
    assert.ok(ok(await posCall('chidi', 'GET', '/orders?tab=paid'), 'paid').orders.some((o) => o.id === Rpaid.id));
    assert.equal(ok(await call('GET', `/api/pickup/reservations/${Rpaid.id}`, tok.c7), 'customer paid').state, 'paid');
    // X20: the existing unpaid order can still be paid and handed over
    const before = await counts();
    await payAndSettle('chidi', Runpaid.id, N(20000));
    const after = await counts();
    assert.deepEqual([after.orders - before.orders, after.moves - before.moves, after.commissions - before.commissions], [1, 1, 1]);
    assert.equal(ok(await posCall('chidi', 'POST', `/orders/${Runpaid.id}/handover`), 'handover unpaid→paid').state, 'handed_over');
  });

  await t.test('C8-04 / X19: vendor disabled → paid order still visible (handover while vendor is off: next subtest); no new reservations', async () => {
    const off = ok(await call('PUT', `/api/admin/pickup/tenants/${id.tenant}/vendor`, tok.ada, { enabled: false, reason: 'Vendor paused pickup' }), 'vendor off');
    assert.equal(off.vendor.enabled, false);
    assert.equal((await eligibility([V4()])).eligible, false);
    assert.equal((await reserve('c6', [V4(1)])).status, 422);
    assert.ok(ok(await posCall('chidi', 'GET', '/orders?tab=paid'), 'paid tab').orders.some((o) => o.id === Rpaid.id), 'paid order never disappears');
    assert.equal(ok(await call('GET', `/api/pickup/reservations/${Rpaid.id}`, tok.c7), 'customer').state, 'paid');
  });

  await t.test('C8-05: disable actions are audited with who/when/what/reason', async () => {
    const audit = ok(await call('GET', `/api/admin/pickup/tenants/${id.tenant}/audit?limit=50`, tok.ada), 'audit');
    for (const action of ['PICKUP_BRANCH_DISABLE', 'PICKUP_VENDOR_DISABLE']) {
      const row = audit.rows.find((x) => x.action === action);
      assert.ok(row, `${action} in ${JSON.stringify(audit.rows.map((x) => x.action))}`);
      assert.equal(row.actor.id, String(id.ada));
      assert.ok(row.at && row.reason);
      assert.ok(row.before !== undefined && row.after !== undefined);
    }
  });

  // ── X23: two tills at the same branch race handover / collect ────────────
  await t.test('X23 / C7-03 / X19: with the vendor still off, two Wuse 2 tills hand over and collect the same paid order at once → one event each', async () => {
    const hand = await Promise.all([posCall('chidi', 'POST', `/orders/${Rpaid.id}/handover`), posCall('gina', 'POST', `/orders/${Rpaid.id}/handover`)]);
    assert.ok(hand.every((r) => r.status === 200 || r.body.code === 'INVALID_STATE'), hand.map((r) => r.text).join(' | '));
    assert.equal(await M('PickupReservationEvent').countDocuments({ reservation: Rpaid.id, action: 'handover' }), 1);
    const col = await Promise.all([posCall('chidi', 'POST', `/orders/${Rpaid.id}/collect`), posCall('gina', 'POST', `/orders/${Rpaid.id}/collect`)]);
    assert.ok(col.every((r) => r.status === 200 || r.body.code === 'INVALID_STATE'), col.map((r) => r.text).join(' | '));
    assert.equal(await M('PickupReservationEvent').countDocuments({ reservation: Rpaid.id, action: 'collected' }), 1);
    assert.equal((await M('PickupReservation').findById(Rpaid.id).lean()).state, 'collected');
  });

  // ── X13: a second success after the order is paid → reconciliation only ─
  await t.test('X13: late duplicate payment on another link of a paid order → still 1 sale / 1 deduction / 1 commission + 1 suspense', async () => {
    const res = await M('PickupReservation').findById(Runpaid.id).lean();
    const before = await counts();
    await M('PickupPaymentAttempt').create({ reservation: res._id, tenant: res.tenant, shopId: res.shopId, revision: res.revision, provider: 'stub',
      reference: 'dhp-lateduplicate0001', amountMinor: res.totalMinor, currency: 'NGN', state: 'expired', expiresAt: new Date(Date.now() - 60000) });
    stub.set('dhp-lateduplicate0001', { status: 'success', amountMinor: res.totalMinor, currency: 'NGN' });
    assert.equal((await settlement.settle('stub', 'dhp-lateduplicate0001')).outcome, 'suspense');
    const after = await counts();
    assert.deepEqual([after.orders, after.moves, after.commissions], [before.orders, before.moves, before.commissions]);
    assert.equal(await M('Order').countDocuments({ pickupReservation: res._id }), 1);
    const s = await M('PickupSuspense').findOne({ reference: 'dhp-lateduplicate0001' }).lean();
    assert.ok(['duplicate', 'late'].includes(s.kind), s.kind);
    assert.equal((await M('PickupReservation').findById(Runpaid.id).lean()).state, 'handed_over', 'order unaffected');
  });

  // ── X18: paid but not collected is never an unpaid no-show ───────────────
  await t.test('X18: paid, window + grace passed → paid_uncollected (not expired_unpaid), sale kept, handover still allowed', async () => {
    // re-enable vendor so a fresh paid order can be made
    ok(await call('PUT', `/api/admin/pickup/tenants/${id.tenant}/vendor`, tok.ada, { enabled: true, reason: 'Resume' }), 'vendor on');
    await M('PickupBranch').updateOne({ shopId: String(id.shopA) }, { $set: { enabled: true }, $unset: { disabledAt: 1 } });
    const R = await reserveOk('c6', [V1(1)]);
    ok(await posCall('gina', 'POST', `/orders/${R.id}/confirm`), 'confirm');
    await payAndSettle('gina', R.id, N(20000));
    const past = new Date(Date.now() - 24 * 3600000);
    await M('PickupReservation').updateOne({ _id: R.id }, { $set: { 'pickupWindow.end': past, holdExpiresAt: past } });
    await runExpiry();
    const doc = await M('PickupReservation').findById(R.id).lean();
    assert.equal(doc.state, 'paid_uncollected');
    assert.ok(doc.saleRef);
    assert.equal(await M('Order').countDocuments({ pickupReservation: R.id }), 1);
    assert.ok(ok(await posCall('gina', 'GET', '/orders?tab=paid'), 'paid tab').orders.some((o) => o.id === R.id));
    const rec = ok(await call('GET', '/api/admin/pickup/reconciliation?status=paid_uncollected', tok.ada), 'rec');
    assert.equal(rec.rows.find((x) => x.reservationId === R.id)?.flag, 'uncollected_overdue');
    assert.equal(ok(await posCall('gina', 'POST', `/orders/${R.id}/handover`), 'handover').state, 'handed_over');
  });

  // ── C3-11: pickup pricing never touches the delivery / shelf price ───────
  await t.test('C3-11: admin pickup pricing + shelf writes leave the product Size and SubProduct prices unchanged', async () => {
    const snap = async () => JSON.stringify([await db.collection('sizes').find({}).sort({ _id: 1 }).toArray(), await db.collection('subproducts').find({}).sort({ _id: 1 }).toArray()]);
    const before = await snap();
    const P = `/api/admin/pickup/tenants/${id.tenant}/branches/${id.shopA}/variants/${id.sp4}:${id.s4}:1`;
    ok(await call('PUT', `${P}/pricing`, tok.ada, { model: 'commission_pct', ratePct: 6, vendorAcceptedAt: new Date().toISOString(), reason: 'New terms' }), 'pricing');
    ok(await call('PUT', `${P}/shelf`, tok.ada, { priceMinor: N(20000), source: 'pos_record', reason: 'Matches till' }), 'shelf');
    assert.equal(await snap(), before);
  });
});
