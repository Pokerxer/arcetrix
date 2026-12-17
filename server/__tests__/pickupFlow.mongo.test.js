'use strict';
// Inspect & Pay at Pickup — customer + POS + payment + settlement + expiry +
// reconciliation end-to-end against a LOCAL Mongo replica set (transactions).
// PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (host only) — never Atlas.
// Stub payment provider only; no gateway is ever called. Fictional fixture.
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
  product: oid(), sp: oid(), s75: oid(), funmi: oid(), gbenga: oid(), chidi: oid(), dayo: oid(), bola: oid(), ada: oid(), efe: oid(),
};

test('pickup end-to-end (local Mongo)', { skip, timeout: 180000 }, async (t) => {
  assert.match(HOST, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+$/, 'pickup DB tests only run against a local mongod');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  const env = { PICKUP_FEATURE_ENABLED: 'true', PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test' };
  const prev = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  await mongoose.connect(`${HOST}/drinks_pickup_flow_${process.pid}?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });
  const M = (name) => require(`../models/${name}`);
  for (const name of ['PickupReservation', 'PickupReservationEvent', 'PickupPaymentAttempt', 'PickupLedgerEntry', 'PickupSuspense', 'PickupVariant', 'PickupBranch', 'Order']) {
    await M(name).createIndexes();
  }
  const { stub } = require('../services/pickup/paymentProvider');
  stub.reset();

  // ── fixture ──────────────────────────────────────────────────────────────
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
  await db.collection('products').insertOne({ _id: id.product, name: 'Harbourline Reserve Shiraz', type: 'wine' });
  await db.collection('subproducts').insertOne({ _id: id.sp, tenant: id.tenant, product: id.product, sku: 'HRS', status: 'active', sizes: [id.s75], baseSellingPrice: 20000 });
  await db.collection('sizes').insertOne({ _id: id.s75, tenant: id.tenant, subproduct: id.sp, size: '75cl', displayName: '75cl', sellingPrice: 20000 });
  await db.collection('warehousestocks').insertOne({ tenant: id.tenant, warehouse: id.whA, subProduct: id.sp, size: id.s75, currentQuantity: 10, reservedQuantity: 0 });
  const hours = [1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '10:00', close: '20:00' }));
  await db.collection('pickupbranches').insertMany([
    { tenant: id.tenant, shopId: String(id.shopA), warehouse: id.whA, enabled: true, address: { line1: '12 Aminu Kano Cres', city: 'Abuja', state: 'FCT' }, addressVerifiedAt: new Date(), hours, instructions: 'Ask at the till', windowMinutes: 120 },
  ]);
  await db.collection('pickupvariants').insertOne({
    tenant: id.tenant, shopId: String(id.shopA), subProduct: id.sp, size: id.s75, packQty: 1, approval: 'approved',
    agreement: { model: 'commission_pct', ratePct: 7.5, version: 1, vendorAcceptedAt: new Date(Date.now() - 864e5) }, agreementHistory: [], shelf: {},
  });
  const grant = (gid, user, wh) => ({ _id: gid, tenant: id.tenant, warehouse: wh, subjectType: 'user', subject: user, actions: ['location:pos_sell'], registers: [] });
  await db.collection('warehouseaccessgrants').insertMany([grant('g-chidi', id.chidi, id.whA), grant('g-dayo', id.dayo, id.whB)]);
  const user = (_id, role, tenant, firstName, lastName, email) => ({ _id, role, tenant, status: 'active', firstName, lastName, email });
  await db.collection('users').insertMany([
    user(id.funmi, 'customer', null, 'Funmi', 'Adeyemi', 'funmi@test.local'),
    user(id.gbenga, 'customer', null, 'Gbenga', 'Okafor', 'gbenga@test.local'),
    user(id.chidi, 'tenant_staff', id.tenant, 'Chidi', 'Eze', 'chidi@test.local'),
    user(id.dayo, 'tenant_staff', id.tenant, 'Dayo', 'Bello', 'dayo@test.local'),
    user(id.bola, 'tenant_admin', id.tenant, 'Bola', 'Ade', 'bola@test.local'),
    user(id.ada, 'super_admin', id.tenant, 'Ada', 'Admin', 'ada@test.local'),
    user(id.efe, 'tenant_owner', id.other, 'Efe', 'Obi', 'efe@test.local'),
  ]);
  const session = (who, tenant, shopId, wh) => ({ tenant, shopId: String(shopId), shopName: 'x', warehouse: wh, terminalType: 'retail', openedBy: who, activeCashier: who, status: 'open', openedAt: new Date() });
  await db.collection('possessions').insertMany([
    session(id.chidi, id.tenant, id.shopA, id.whA), session(id.dayo, id.tenant, id.shopB, id.whB),
    session(id.efe, id.other, id.shopC, id.whC), session(id.ada, id.tenant, id.shopA, id.whA),
  ]);
  const sign = (payload) => `Bearer ${jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' })}`;
  const tok = {
    funmi: sign({ userId: String(id.funmi), role: 'customer' }),
    gbenga: sign({ userId: String(id.gbenga), role: 'customer' }),
    adaAdmin: sign({ userId: String(id.ada), role: 'super_admin' }),
    bolaAdmin: sign({ userId: String(id.bola), role: 'tenant_admin' }),
  };
  const pos = (u, tenant) => sign({ type: 'pos', userId: String(u), tenantId: String(tenant) });
  tok.chidi = pos(id.chidi, id.tenant); tok.dayo = pos(id.dayo, id.tenant); tok.efe = pos(id.efe, id.other); tok.adaPos = pos(id.ada, id.tenant);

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
    return { status: res.status, body: JSON.parse(text), text };
  };
  const ok = (r, label, status = 200) => { assert.equal(r.status, status, `${label}: ${r.text}`); return r.body.data; };
  const item = (quantity = 1) => [{ subProductId: String(id.sp), sizeId: String(id.s75), packQty: 1, quantity }];
  const counts = async () => ({
    orders: await M('Order').countDocuments({ pickupReservation: { $exists: true } }),
    moves: await db.collection('inventorymovements').countDocuments({}),
    commissions: await M('PickupLedgerEntry').countDocuments({ kind: 'dh_commission' }),
    stock: await db.collection('warehousestocks').findOne({ warehouse: id.whA }),
  });

  // ── eligibility (public) ─────────────────────────────────────────────────
  let el = ok(await call('POST', '/api/pickup/eligibility', null, { items: item(1) }), 'eligibility');
  assert.equal(el.eligible, true);
  assert.deepEqual(el.branches.map((b) => [b.shopId, b.name, b.totalMinor, b.tenantName]), [[String(id.shopA), 'Wuse 2', N(20000), 'Harbourline Wines']]);
  el = ok(await call('POST', '/api/pickup/eligibility', null, { items: item(11) }), 'eligibility stock');
  assert.equal(el.eligible, false);
  assert.deepEqual(el.ineligibleItems, [{ index: 0, reason: 'not_available' }]); // M3: public eligibility never reveals stock
  assert.ok(!/margin|payout|commission/i.test(JSON.stringify(el)), 'customers never see margin/payout reasons');

  // ── create (C4-02: nothing to pay, no stock movement) ────────────────────
  assert.equal((await call('POST', '/api/pickup/reservations', null, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item() })).status, 401);
  assert.equal((await call('POST', '/api/pickup/reservations', tok.bolaAdmin, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item() })).status, 403);
  let r = await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.other), shopId: String(id.shopA), items: item() });
  assert.equal(r.status, 404, 'branch tenant is enforced');
  r = await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopB), items: item() });
  assert.equal(r.status, 422);
  assert.equal(r.body.code, 'PICKUP_NOT_ELIGIBLE');
  assert.deepEqual(r.body.reasons, ['not_available']);
  const before = await counts();
  const R1 = ok(await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1), totalMinor: 1 }), 'create R1', 201);
  assert.equal(R1.state, 'reserved_unconfirmed');
  assert.equal(R1.totalMinor, N(20000), 'client-sent totals are ignored');
  assert.match(R1.number, /^DH-PU-\d{5}$/);
  assert.deepEqual(Object.keys(R1).sort(), ['branch', 'confirmDeadline', 'createdAt', 'currency', 'holdExpiresAt', 'id', 'items', 'number', 'payment', 'pendingRevision', 'pickupWindow', 'revision', 'state', 'tenantName', 'totalMinor', 'updatedAt'].sort());
  assert.deepEqual(Object.keys(R1.items[0]).sort(), ['lineId', 'lineTotalMinor', 'name', 'packLabel', 'packQty', 'quantity', 'sizeId', 'sizeLabel', 'subProductId', 'unitPriceMinor'].sort());
  const after = await counts();
  assert.deepEqual([after.orders, after.moves, after.commissions, after.stock.reservedQuantity, after.stock.currentQuantity], [before.orders, before.moves, before.commissions, 0, 10]);
  const R2 = ok(await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(3) }), 'create R2', 201);
  const mine = ok(await call('GET', '/api/pickup/reservations/mine', tok.funmi), 'mine');
  assert.ok(Array.isArray(mine));
  assert.deepEqual(mine.map((x) => x.id), [R2.id, R1.id], 'newest first, bare array');
  assert.equal((await call('GET', `/api/pickup/reservations/${R1.id}`, tok.gbenga)).status, 404, 'P12');
  assert.equal((await call('POST', `/api/pickup/reservations/${R1.id}/code`, tok.funmi)).body.code, 'INVALID_STATE');

  // ── POS access rules ─────────────────────────────────────────────────────
  r = await call('GET', '/api/pos/pickup/orders', tok.adaAdmin);
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'POS_TOKEN_REQUIRED', 'admin JWTs refused');
  assert.equal((await call('GET', '/api/pos/pickup/orders', tok.adaPos)).status, 403, 'platform role with a POS token refused');
  assert.equal((await call('GET', `/api/pos/pickup/orders?shopId=${id.shopB}`, tok.chidi)).body.code, 'SHOP_MISMATCH');
  assert.equal((await call('GET', `/api/pos/pickup/orders/${R1.id}`, tok.dayo)).status, 404, 'other branch');
  assert.equal((await call('GET', `/api/pos/pickup/orders/${R1.id}`, tok.efe)).status, 404, 'other tenant');
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R1.id}/mark-paid`, tok.chidi, { status: 'paid' })).status, 404, 'no mark-paid');
  const queue = ok(await call('GET', `/api/pos/pickup/orders?tab=needs_confirmation&shopId=${id.shopA}`, tok.chidi), 'queue');
  assert.equal(queue.counts.needs_confirmation, 2);
  assert.equal(queue.orders[0].firstName, 'Funmi');
  const detail = await call('GET', `/api/pos/pickup/orders/${R1.id}`, tok.chidi);
  assert.ok(!/Adeyemi|funmi@test/.test(detail.text), 'D10: first name only at the till');
  assert.equal((await call('GET', '/api/pos/pickup/orders', tok.dayo)).body.data.counts.needs_confirmation, 0);

  // ── confirm → hold (C4-03) ───────────────────────────────────────────────
  let p1 = ok(await call('POST', `/api/pos/pickup/orders/${R1.id}/confirm`, tok.chidi), 'confirm');
  assert.equal(p1.state, 'confirmed_held');
  assert.ok(p1.pickupWindow.start && p1.pickupWindow.end);
  assert.equal((await counts()).stock.reservedQuantity, 1);
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R1.id}/confirm`, tok.chidi)).body.code, 'INVALID_STATE');

  // ── codes + lookup (C5) ──────────────────────────────────────────────────
  const code1 = ok(await call('POST', `/api/pickup/reservations/${R1.id}/code`, tok.funmi), 'code');
  const code2 = ok(await call('POST', `/api/pickup/reservations/${R1.id}/code`, tok.funmi), 'code again');
  assert.match(code2.qrPayload, /^dhr1\.[A-Za-z0-9_-]{43}$/);
  assert.match(code2.backupCode, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.match(code2.qrSvg, /^<svg/);
  const notRecognised = (x) => { assert.equal(x.status, 404); assert.equal(x.body.code, 'PICKUP_CODE_NOT_RECOGNISED'); return x.text; };
  const oldBody = notRecognised(await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: code1.qrPayload }));
  const stateBefore = (await M('PickupReservation').findById(R1.id).lean()).state;
  for (let i = 0; i < 3; i += 1) {
    const hit = ok(await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: code2.qrPayload }), 'lookup');
    assert.equal(hit.reservation.id, R1.id);
  }
  const typed = ok(await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: code2.backupCode.toLowerCase().replace('-', ' ') }), 'typed backup');
  assert.equal(typed.reservation.id, R1.id);
  assert.equal((await M('PickupReservation').findById(R1.id).lean()).state, stateBefore, 'lookup never changes state');
  assert.equal((await counts()).orders, 0);
  const wrongBranch = notRecognised(await call('POST', '/api/pos/pickup/lookup', tok.dayo, { code: code2.qrPayload }));
  const otherTenant = notRecognised(await call('POST', '/api/pos/pickup/lookup', tok.efe, { code: code2.qrPayload }));
  const random = notRecognised(await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: 'ZZZZ-ZZZZ' }));
  assert.equal(wrongBranch, oldBody); assert.equal(otherTenant, oldBody); assert.equal(random, oldBody);
  assert.equal((await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: 'dhp-abc123def456' })).body.code, 'PAYMENT_QR_SCANNED');
  for (let i = 0; i < 10; i += 1) await call('POST', '/api/pos/pickup/lookup', tok.dayo, { code: `ABCD-${String(1000 + i)}` });
  r = await call('POST', '/api/pos/pickup/lookup', tok.dayo, { code: 'ABCD-EFGH' });
  assert.equal(r.status, 423);
  assert.equal(r.body.code, 'LOOKUP_LOCKED');
  notRecognised(await call('POST', '/api/pos/pickup/lookup', tok.dayo, { code: code2.qrPayload })); // QR still allowed
  assert.ok(await db.collection('auditlogs').findOne({ action: 'PICKUP_LOOKUP_LOCKOUT' }));

  // ── revisions (reduce only; customer must accept) ────────────────────────
  ok(await call('POST', `/api/pos/pickup/orders/${R2.id}/confirm`, tok.chidi), 'confirm R2');
  assert.equal((await counts()).stock.reservedQuantity, 4);
  const rev = (lines) => call('POST', `/api/pos/pickup/orders/${R2.id}/revisions`, tok.chidi, { lines });
  assert.deepEqual((await rev([{ lineId: 'L1', quantity: 4 }])).body.reasons, ['quantity_increase']);
  assert.deepEqual((await rev([{ lineId: 'L1', quantity: 0 }])).body.reasons, ['empty_basket']);
  assert.equal((await rev([{ lineId: 'L1', quantity: 0 }])).body.code, 'REVISION_CHECK_FAILED');
  const proposed = ok(await rev([{ lineId: 'L1', quantity: 2 }]), 'revise');
  assert.deepEqual([proposed.pendingRevision.totalMinor, proposed.pendingRevision.previousTotalMinor, proposed.totalMinor], [N(40000), N(60000), N(60000)]);
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R2.id}/payment-link`, tok.chidi, { channel: 'qr' })).body.code, 'REVISION_PENDING');
  const accepted = ok(await call('POST', `/api/pickup/reservations/${R2.id}/revisions/2/accept`, tok.funmi), 'accept');
  assert.deepEqual([accepted.revision, accepted.totalMinor, accepted.pendingRevision], [2, N(40000), null]);
  assert.equal((await counts()).stock.reservedQuantity, 3, 'released the removed unit');

  // ── payment link + live-attempt rules ────────────────────────────────────
  const link1 = ok(await call('POST', `/api/pos/pickup/orders/${R1.id}/payment-link`, tok.chidi, { channel: 'qr' }), 'link').attempt;
  assert.match(link1.reference, /^dhp-/);
  assert.equal(link1.amountMinor, N(20000));
  assert.equal(link1.state, 'pending');
  assert.equal(ok(await call('POST', `/api/pos/pickup/orders/${R1.id}/payment-link`, tok.chidi, {}), 'resend').attempt.reference, link1.reference, 'resend = same link');
  assert.equal((await call('POST', `/api/pickup/reservations/${R1.id}/cancel`, tok.funmi)).body.code, 'PAYMENT_IN_PROGRESS');
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R1.id}/cancel`, tok.chidi, { reason: 'customer_declined' })).body.code, 'PAYMENT_IN_PROGRESS');
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R1.id}/handover`, tok.chidi)).body.code, 'INVALID_STATE', 'no handover before verified payment');
  assert.equal(ok(await call('GET', `/api/pos/pickup/orders/${R1.id}/payment-status`, tok.chidi), 'status pending').state, 'pending');

  // ── settlement: concurrent webhook + poll → exactly one of each (C7-01/02) ─
  const settlement = require('../services/pickup/settlement');
  stub.set(link1.reference, { status: 'success', amountMinor: N(20000), currency: 'NGN', metadata: { reservationId: R1.id } });
  const results = await Promise.all([
    ...Array.from({ length: 5 }, () => settlement.settle('stub', link1.reference)),
    ...Array.from({ length: 5 }, () => call('GET', `/api/pos/pickup/orders/${R1.id}/payment-status`, tok.chidi)),
  ]);
  assert.equal(results.slice(0, 5).filter((x) => x.outcome === 'settled').length + results.slice(5).filter(Boolean).length >= 1, true);
  let c = await counts();
  assert.deepEqual([c.orders, c.moves, c.commissions], [1, 1, 1]);
  assert.deepEqual([c.stock.currentQuantity, c.stock.reservedQuantity], [9, 2], 'hold converted to one deduction');
  const sale = await M('Order').findOne({ pickupReservation: R1.id }).lean();
  assert.deepEqual([sale.channel, sale.source, sale.settlementOwner, sale.paymentMethod, sale.paymentStatus, sale.totalAmount], ['pickup', 'pos', 'platform', 'card', 'paid', 20000]);
  const ledger = await M('PickupLedgerEntry').find({ reservation: R1.id }).lean();
  const amt = (k) => ledger.find((e) => e.kind === k).amountMinor;
  assert.deepEqual([amt('customer_payment'), amt('vendor_payout_payable'), amt('dh_commission'), amt('provider_fee')], [N(20000), N(18500), N(1500), null]);
  const st = ok(await call('GET', `/api/pos/pickup/orders/${R1.id}/payment-status`, tok.chidi), 'status verified');
  assert.deepEqual([st.state, st.reservationState, st.sale.number], ['verified', 'paid', `${R1.number}-S`]);
  // webhook replay through the real dispatch line is a no-op
  await require('../services/paystackWebhook').processEvent({ event: 'charge.success', data: { reference: link1.reference } });
  c = await counts();
  assert.deepEqual([c.orders, c.moves, c.commissions], [1, 1, 1]);
  assert.equal(await M('PickupSuspense').countDocuments({}), 0);

  // ── handover / collect (C7-03) ───────────────────────────────────────────
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R1.id}/collect`, tok.chidi)).body.code, 'INVALID_STATE');
  assert.equal(ok(await call('POST', `/api/pos/pickup/orders/${R1.id}/handover`, tok.chidi), 'handover').state, 'handed_over');
  assert.equal(ok(await call('POST', `/api/pos/pickup/orders/${R1.id}/collect`, tok.chidi), 'collect').state, 'collected');
  ok(await call('POST', `/api/pos/pickup/orders/${R1.id}/collect`, tok.chidi), 'collect again');
  assert.equal(await M('PickupReservationEvent').countDocuments({ reservation: R1.id, action: 'collected' }), 1);
  const collectedScan = ok(await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: code2.qrPayload }), 'scan collected');
  assert.equal(collectedScan.reservation.state, 'collected');
  assert.equal((await counts()).orders, 1, 'repeat scans create no sale');

  // ── amount mismatch → suspense, no sale (C6-04, X11) ─────────────────────
  const link2 = ok(await call('POST', `/api/pos/pickup/orders/${R2.id}/payment-link`, tok.chidi, {}), 'link R2').attempt;
  assert.equal(link2.amountMinor, N(40000));
  stub.set(link2.reference, { status: 'success', amountMinor: N(39000), currency: 'NGN' });
  assert.equal((await settlement.settle('stub', link2.reference)).outcome, 'suspense');
  const st2 = ok(await call('GET', `/api/pos/pickup/orders/${R2.id}/payment-status`, tok.chidi), 'status mismatch');
  assert.deepEqual([st2.state, st2.reservationState, st2.sale], ['mismatch', 'awaiting_payment', null]);
  assert.equal(st2.suspense[0].kind, 'mismatch');
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R2.id}/payment-link`, tok.chidi, {})).body.code, 'PAYMENT_UNDER_REVIEW');
  assert.equal((await counts()).orders, 1);

  // ── unknown reference → suspense ─────────────────────────────────────────
  stub.set('dhp-unknownref0001', { status: 'success', amountMinor: N(5000) });
  assert.equal((await settlement.settle('stub', 'dhp-unknownref0001')).outcome, 'suspense');
  assert.ok(await M('PickupSuspense').findOne({ reference: 'dhp-unknownref0001', kind: 'unknown_reference' }));

  // ── failed link → back to ready; later success on it → late suspense ────
  const R3 = ok(await call('POST', '/api/pickup/reservations', tok.gbenga, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'R3', 201);
  ok(await call('POST', `/api/pos/pickup/orders/${R3.id}/confirm`, tok.chidi), 'confirm R3');
  const link3 = ok(await call('POST', `/api/pos/pickup/orders/${R3.id}/payment-link`, tok.chidi, {}), 'link R3').attempt;
  stub.set(link3.reference, { status: 'failed' });
  const st3 = ok(await call('GET', `/api/pos/pickup/orders/${R3.id}/payment-status`, tok.chidi), 'status failed');
  assert.deepEqual([st3.state, st3.reservationState], ['failed', 'confirmed_held']);
  stub.set(link3.reference, { status: 'success', amountMinor: N(20000) });
  assert.equal((await settlement.settle('stub', link3.reference)).outcome, 'suspense');
  assert.ok(await M('PickupSuspense').findOne({ reference: link3.reference, kind: 'late' }));
  assert.equal((await counts()).orders, 1, 'late payment creates no sale');

  // ── decline ──────────────────────────────────────────────────────────────
  const R4 = ok(await call('POST', '/api/pickup/reservations', tok.gbenga, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'R4', 201);
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R4.id}/decline`, tok.chidi, { reason: 'other' })).body.code, 'REASON_REQUIRED');
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R4.id}/decline`, tok.chidi, { reason: 'bored' })).body.code, 'REASON_REQUIRED');
  const declined = ok(await call('POST', `/api/pos/pickup/orders/${R4.id}/decline`, tok.chidi, { reason: 'other', note: 'Shelf damaged' }), 'decline');
  assert.equal(declined.state, 'declined');

  // ── expiry ───────────────────────────────────────────────────────────────
  const R5 = ok(await call('POST', '/api/pickup/reservations', tok.gbenga, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'R5', 201);
  const past = new Date(Date.now() - 60000);
  await M('PickupReservation').updateOne({ _id: R5.id }, { $set: { confirmDeadline: past } });
  await M('PickupReservation').updateOne({ _id: R3.id }, { $set: { holdExpiresAt: past } });
  const reservedBefore = (await counts()).stock.reservedQuantity;
  const { runExpiry } = require('../services/pickup/expiry');
  const sweep = await runExpiry();
  assert.equal(sweep.expiredReservations, 1);
  assert.equal((await M('PickupReservation').findById(R5.id).lean()).state, 'expired_unpaid');
  // M2: R3 has an open 'late' suspense row (the customer's money arrived) → never expired_unpaid
  assert.equal((await M('PickupReservation').findById(R3.id).lean()).state, 'confirmed_held');
  assert.equal((await counts()).stock.reservedQuantity, reservedBefore, 'R3 hold kept while its payment is under review');
  // H2: every run stamps expiryLastRunAt, shown in GET /config
  const cfg = ok(await call('GET', '/api/admin/pickup/config', tok.adaAdmin), 'config');
  assert.ok(cfg.expiryLastRunAt && Math.abs(new Date(cfg.expiryLastRunAt) - Date.now()) < 60000, 'expiryLastRunAt shown');

  // ── H1: abandoned / in-flight gateway statuses never fail an attempt ────
  const R6 = ok(await call('POST', '/api/pickup/reservations', tok.gbenga, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'R6', 201);
  ok(await call('POST', `/api/pos/pickup/orders/${R6.id}/confirm`, tok.chidi), 'confirm R6');
  const link6 = ok(await call('POST', `/api/pos/pickup/orders/${R6.id}/payment-link`, tok.chidi, {}), 'link R6').attempt;
  const att6 = () => M('PickupPaymentAttempt').findOne({ reference: link6.reference }).lean();
  const res6 = async () => (await M('PickupReservation').findById(R6.id).lean()).state;
  // within TTL: an "abandoned" verify leaves the attempt live and the reservation awaiting_payment
  stub.set(link6.reference, { gatewayStatus: 'abandoned', amountMinor: N(20000) });
  assert.equal((await settlement.settle('stub', link6.reference)).outcome, 'pending');
  assert.deepEqual([(await att6()).state, await res6()], ['pending', 'awaiting_payment']);
  assert.equal(ok(await call('GET', `/api/pos/pickup/orders/${R6.id}/payment-status`, tok.chidi), 'status abandoned').state, 'pending');
  assert.equal(ok(await call('POST', `/api/pos/pickup/orders/${R6.id}/payment-link`, tok.chidi, {}), 'resend R6').attempt.reference, link6.reference, 'within TTL: same link, never a second one');
  // past TTL but inside the margin: expiry changes nothing; a new link is refused
  await M('PickupPaymentAttempt').updateOne({ reference: link6.reference }, { $set: { expiresAt: past } });
  await M('PickupReservation').updateOne({ _id: R6.id }, { $set: { holdExpiresAt: past } });
  await runExpiry();
  assert.deepEqual([(await att6()).state, await res6()], ['pending', 'awaiting_payment']);
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R6.id}/payment-link`, tok.chidi, {})).body.code, 'PREVIOUS_ATTEMPT_UNCERTAIN');
  // past TTL + margin, money still in flight → uncertain (kept live, reservation kept)
  const { ATTEMPT_MARGIN_MS } = require('../services/pickup/expiry');
  await M('PickupPaymentAttempt').updateOne({ reference: link6.reference }, { $set: { expiresAt: new Date(Date.now() - ATTEMPT_MARGIN_MS - 60000) } });
  stub.set(link6.reference, { gatewayStatus: 'processing', amountMinor: N(20000) });
  await runExpiry();
  assert.deepEqual([(await att6()).state, await res6()], ['uncertain', 'awaiting_payment']);
  // past TTL + margin, abandoned → expired (never 'failed'); the hold then lapses normally
  stub.set(link6.reference, { gatewayStatus: 'abandoned', amountMinor: N(20000) });
  await runExpiry();
  assert.deepEqual([(await att6()).state, await res6()], ['expired', 'expired_unpaid']);
  assert.equal(await M('PickupPaymentAttempt').countDocuments({ reservation: R6.id, state: 'failed' }), 0);

  // ── customer cancel (free, unpaid) ───────────────────────────────────────
  const R7 = ok(await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'R7', 201);
  assert.equal(ok(await call('POST', `/api/pickup/reservations/${R7.id}/cancel`, tok.funmi), 'cancel').state, 'cancelled');
  assert.equal((await call('POST', `/api/pickup/reservations/${R7.id}/cancel`, tok.gbenga)).status, 404);

  // ── reconciliation (platform admin) ──────────────────────────────────────
  const rec = ok(await call('GET', '/api/admin/pickup/reconciliation', tok.adaAdmin), 'reconciliation');
  assert.equal(rec.totals.customerPaidMinor, N(20000));
  assert.equal(rec.totals.commissionMinor, N(1500));
  assert.equal(rec.totals.netMarginIsEstimate, true);
  const row = rec.rows.find((x) => x.reservationId === R1.id);
  assert.deepEqual([row.ledger, row.flag, row.providerFeeMinor, row.links.sale, row.state], ['balanced', null, null, String(sale._id), 'collected']);
  assert.ok(row.links.stock && row.links.commission);
  assert.ok(rec.exceptions.some((e) => e.flag === 'suspense_open' && e.reservationId === null), 'unknown reference listed');
  const susp = ok(await call('GET', '/api/admin/pickup/reconciliation?status=suspense', tok.adaAdmin), 'rec suspense');
  assert.deepEqual(susp.rows.map((x) => x.reservationId).sort(), [R2.id, R3.id].sort());
  const byRef = ok(await call('GET', `/api/admin/pickup/reconciliation?q=${link1.reference}`, tok.adaAdmin), 'rec q');
  assert.deepEqual(byRef.rows.map((x) => x.number), [R1.number]);
  assert.equal((await call('GET', '/api/admin/pickup/reconciliation', tok.bolaAdmin)).status, 403);

  // ── L7: no revision while a (non-live) attempt is still attached ─────────
  assert.equal((await call('POST', `/api/pos/pickup/orders/${R2.id}/revisions`, tok.chidi, { lines: [{ lineId: 'L1', quantity: 1 }] })).body.code, 'INVALID_STATE', 'R2 has a mismatch attempt attached');

  // ── L4: array / object query params → 400, never a 500 ───────────────────
  for (const path of ['/api/admin/pickup/reconciliation?status=paid_uncollected&status=refunded', '/api/admin/pickup/reconciliation?q=a&q=b',
    `/api/admin/pickup/tenants/${id.tenant}/audit?shopId=a&shopId=b`, `/api/admin/pickup/tenants/${id.tenant}/branches/${id.shopA}/variants?eligibility=all&eligibility=eligible`]) {
    const res = await call('GET', path, tok.adaAdmin);
    assert.deepEqual([res.status, res.body.code], [400, 'VALIDATION_ERROR'], path);
  }

  // ── L2: codes die 24 h after a terminal state ────────────────────────────
  await M('PickupReservation').collection.updateOne({ _id: new mongoose.Types.ObjectId(R1.id) }, { $set: { updatedAt: new Date(Date.now() - 25 * 3600000) } });
  assert.equal((await runExpiry()).codesWiped, 1);
  const r1Doc = await M('PickupReservation').findById(R1.id).lean();
  assert.deepEqual([r1Doc.codeHash, r1Doc.backupHash], [undefined, undefined]);
  notRecognised(await call('POST', '/api/pos/pickup/lookup', tok.chidi, { code: code2.qrPayload }));

  // ── M3: verify throttle — at most one provider verify per attempt per 10 s
  const R9 = ok(await call('POST', '/api/pickup/reservations', tok.gbenga, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'R9', 201);
  ok(await call('POST', `/api/pos/pickup/orders/${R9.id}/confirm`, tok.chidi), 'confirm R9');
  const link9 = ok(await call('POST', `/api/pos/pickup/orders/${R9.id}/payment-link`, tok.chidi, {}), 'link R9').attempt;
  const realVerify = stub.verify;
  let verifies = 0;
  stub.verify = async (ref) => { verifies += 1; return realVerify.call(stub, ref); };
  try {
    for (let i = 0; i < 3; i += 1) ok(await call('GET', `/api/pos/pickup/orders/${R9.id}/payment-status`, tok.chidi), 'poll');
    assert.equal(verifies, 1, 'three polls inside 10 s → one provider verify');
  } finally { stub.verify = realVerify; }

  // ── M2: paid but the stock is gone → refund_pending, never expired_unpaid ─
  const ws = await db.collection('warehousestocks').findOne({ warehouse: id.whA });
  await db.collection('warehousestocks').updateOne({ _id: ws._id }, { $set: { currentQuantity: 0 } });
  stub.set(link9.reference, { status: 'success', amountMinor: N(20000), currency: 'NGN' });
  const ordersBefore = (await counts()).orders;
  assert.equal((await settlement.settle('stub', link9.reference)).outcome, 'suspense');
  const r9 = await M('PickupReservation').findById(R9.id).lean();
  assert.deepEqual([r9.state, r9.holdState, r9.saleRef], ['refund_pending', 'released', null]);
  assert.ok(await M('PickupSuspense').findOne({ reference: link9.reference, kind: 'unfulfillable', state: 'open' }));
  assert.ok(await M('PickupReservationEvent').findOne({ reservation: R9.id, action: 'payment_unfulfillable', to: 'refund_pending' }));
  assert.equal((await db.collection('warehousestocks').findOne({ _id: ws._id })).reservedQuantity, ws.reservedQuantity - 1, 'hold released');
  assert.equal((await counts()).orders, ordersBefore, 'no sale');
  await M('PickupReservation').updateOne({ _id: R9.id }, { $set: { holdExpiresAt: past } });
  await runExpiry();
  assert.equal((await M('PickupReservation').findById(R9.id).lean()).state, 'refund_pending');
  await db.collection('warehousestocks').updateOne({ _id: ws._id }, { $set: { currentQuantity: ws.currentQuantity } });

  // ── M1: webhook while the flag is off / provider refused → suspense + ack ─
  const webhook = require('../services/paystackWebhook');
  const ordersNow = (await counts()).orders;
  process.env.PICKUP_FEATURE_ENABLED = 'false';
  await webhook.processEvent({ event: 'charge.success', data: { reference: 'dhp-flagoffref00001', amount: N(20000), currency: 'NGN' } });
  process.env.PICKUP_FEATURE_ENABLED = 'true';
  const off = await M('PickupSuspense').findOne({ reference: 'dhp-flagoffref00001' }).lean();
  assert.deepEqual([off.kind, off.state, off.amountMinor], ['feature_off', 'open', N(20000)]);
  // unknown reference with a provider other than the configured one → refused → unknown_reference, no throw
  await webhook.processEvent({ event: 'charge.success', data: { reference: 'dhp-refusedref00001', amount: N(1000), currency: 'NGN' } });
  assert.equal((await M('PickupSuspense').findOne({ reference: 'dhp-refusedref00001' }).lean()).kind, 'unknown_reference');
  delete process.env.PICKUP_PAYMENT_PROVIDER; // unconfigured
  await webhook.processEvent({ event: 'charge.success', data: { reference: 'dhp-unconfigured001', amount: N(1000), currency: 'NGN' } });
  process.env.PICKUP_PAYMENT_PROVIDER = 'stub';
  assert.equal((await M('PickupSuspense').findOne({ reference: 'dhp-unconfigured001' }).lean()).kind, 'unknown_reference');
  assert.equal((await counts()).orders, ordersNow, 'webhook parking creates no sale');

  // ── M3: at most 3 open unpaid reservations per customer ──────────────────
  // funmi already has R2 (awaiting payment, under review)
  ok(await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'open 2', 201);
  ok(await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) }), 'open 3', 201);
  const fourth = await call('POST', '/api/pickup/reservations', tok.funmi, { tenantId: String(id.tenant), shopId: String(id.shopA), items: item(1) });
  assert.deepEqual([fourth.status, fourth.body.code], [409, 'TOO_MANY_OPEN_RESERVATIONS']);

  // ── L6: an inactive tenant is refused by the vendor gate ─────────────────
  await db.collection('tenants').updateOne({ _id: id.tenant }, { $set: { status: 'suspended' } });
  const elOff = ok(await call('POST', '/api/pickup/eligibility', null, { items: item(1) }), 'eligibility inactive');
  assert.deepEqual([elOff.eligible, elOff.branches.length], [false, 0]);
  const ovOff = ok(await call('GET', `/api/admin/pickup/tenants/${id.tenant}`, tok.adaAdmin), 'overview inactive');
  assert.equal(ovOff.vendor.active, false);
  assert.equal(ovOff.branches.find((b) => b.shopId === String(id.shopA)).state, 'off');
  await db.collection('tenants').updateOne({ _id: id.tenant }, { $set: { status: 'approved' } });

  // ── H2: the scheduled tick is a no-op with the flag off ──────────────────
  const { tickPickupExpiry } = require('../jobs/pickupExpiry.job');
  let ran = 0;
  assert.deepEqual(await tickPickupExpiry({ env: { PICKUP_FEATURE_ENABLED: 'false' }, run: async () => { ran += 1; } }), { skipped: 'flag_off' });
  await tickPickupExpiry({ env: { PICKUP_FEATURE_ENABLED: 'true' }, run: async () => { ran += 1; return {}; } });
  assert.equal(ran, 1);

  // ── flag off → every pickup route 404s again ─────────────────────────────
  process.env.PICKUP_FEATURE_ENABLED = 'false';
  for (const [m, path, auth] of [['POST', '/api/pickup/eligibility', null], ['GET', '/api/pickup/reservations/mine', tok.funmi],
    ['GET', '/api/pos/pickup/orders', tok.chidi], ['GET', '/api/admin/pickup/reconciliation', tok.adaAdmin]]) {
    assert.equal((await call(m, path, auth, m === 'POST' ? { items: item() } : undefined)).status, 404, path);
  }
  process.env.PICKUP_FEATURE_ENABLED = 'true';
});
