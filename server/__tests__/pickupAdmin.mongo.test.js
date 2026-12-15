'use strict';
// /api/admin/pickup end-to-end against a LOCAL Mongo (never Atlas).
// Set PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (host only), or run the
// full suite with DRINKSHARBOUR_VENUE_TEST_MONGO_URI (its host is reused).
// Each run owns a throwaway database drinks_pickup_test_<pid>, dropped after.
// Fictional fixture: Harbourline Wines (Wuse 2, Garki) + Control Vendor.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');

function localHost() {
  const explicit = process.env.PICKUP_TEST_MONGO_URI;
  if (explicit) return explicit.replace(/\/+$/, '');
  const venue = process.env.DRINKSHARBOUR_VENUE_TEST_MONGO_URI;
  return venue ? venue.match(/^mongodb:\/\/[^/]+/)?.[0] : null;
}
const HOST = localHost();
const LOCAL = /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+$/;
const skip = !HOST ? 'set PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (local only)' : false;

const oid = () => new mongoose.Types.ObjectId();
const N = (n) => n * 100;
const ids = {
  tenant: oid(), other: oid(), shopA: oid(), shopB: oid(), shopC: oid(), whA: oid(), whB: oid(), whC: oid(),
  product: oid(), sp: oid(), s75: oid(), sMag: oid(), otherSp: oid(), otherSize: oid(), admin: oid(), staffRole: oid(),
};
const T = `/tenants/${ids.tenant}`;
const A = `${T}/branches/${ids.shopA}`;
const keyV1 = `${ids.sp}:${ids.s75}:1`;
const keyMag = `${ids.sp}:${ids.sMag}:1`;
const keyPack = `${ids.sp}:${ids.s75}:6`;

test('pickup admin API (local Mongo)', { skip, timeout: 120000 }, async (t) => {
  assert.match(HOST, LOCAL, 'pickup DB tests only run against a local mongod');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  const env = { PICKUP_FEATURE_ENABLED: 'true', PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test' };
  const prevEnv = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  await mongoose.connect(`${HOST}/drinks_pickup_test_${process.pid}?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    for (const [k, v] of Object.entries(prevEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });

  const models = ['PickupConfig', 'PickupBranch', 'PickupVariant', 'PickupReservation', 'PickupReservationEvent', 'PickupPaymentAttempt', 'PickupLedgerEntry', 'PickupSuspense']
    .map((m) => require(`../models/${m}`));
  for (const M of models) await M.createIndexes();

  // ── fixture ────────────────────────────────────────────────────────────────
  const db = mongoose.connection.db;
  await db.collection('tenants').insertMany([
    { _id: ids.tenant, name: 'Harbourline Wines', status: 'approved', isActive: true, revenueModel: 'commission',
      posSettings: { shops: [
        { _id: ids.shopA, name: 'Wuse 2', mode: 'retail', active: true, warehouse: ids.whA },
        { _id: ids.shopB, name: 'Garki', mode: 'retail', active: true, warehouse: ids.whB },
      ] } },
    { _id: ids.other, name: 'Control Vendor', status: 'approved', isActive: true,
      posSettings: { shops: [{ _id: ids.shopC, name: 'Control Shop', mode: 'retail', active: true, warehouse: ids.whC }] } },
  ]);
  await db.collection('warehouses').insertMany([
    { _id: ids.whA, tenant: ids.tenant, name: 'Wuse 2 store', code: 'WU2', isActive: true },
    { _id: ids.whB, tenant: ids.tenant, name: 'Garki store', code: 'GRK', isActive: true },
    { _id: ids.whC, tenant: ids.other, name: 'Control store', code: 'CTL', isActive: true },
  ]);
  await db.collection('products').insertOne({ _id: ids.product, name: 'Harbourline Reserve Shiraz', type: 'wine' });
  await db.collection('subproducts').insertMany([
    { _id: ids.sp, tenant: ids.tenant, product: ids.product, sku: 'HRS', status: 'active', sizes: [ids.s75, ids.sMag], baseSellingPrice: 20000 },
    { _id: ids.otherSp, tenant: ids.other, product: ids.product, sku: 'CTL', status: 'active', sizes: [ids.otherSize], baseSellingPrice: 20000 },
  ]);
  await db.collection('sizes').insertMany([
    { _id: ids.s75, tenant: ids.tenant, subproduct: ids.sp, size: '75cl', displayName: '75cl', sellingPrice: 20000 },
    { _id: ids.sMag, tenant: ids.tenant, subproduct: ids.sp, size: '1.5L', displayName: '1.5L Magnum', sellingPrice: 38000 },
    { _id: ids.otherSize, tenant: ids.other, subproduct: ids.otherSp, size: '75cl', sellingPrice: 20000 },
  ]);
  await db.collection('warehousestocks').insertMany([
    { tenant: ids.tenant, warehouse: ids.whA, subProduct: ids.sp, size: ids.s75, currentQuantity: 10, reservedQuantity: 0 },
    { tenant: ids.tenant, warehouse: ids.whA, subProduct: ids.sp, size: ids.sMag, currentQuantity: 3, reservedQuantity: 0 },
  ]);
  await db.collection('warehouseaccessgrants').insertOne({
    _id: `grant-${ids.whA}`, tenant: ids.tenant, warehouse: ids.whA, subjectType: 'role', subject: ids.staffRole,
    actions: ['location:pos_sell'], registers: [],
  });
  await db.collection('users').insertOne({ _id: ids.admin, email: 'ada@test.local', role: 'super_admin', status: 'active', firstName: 'Ada', lastName: 'Admin' });
  const auth = `Bearer ${jwt.sign({ userId: String(ids.admin), role: 'super_admin' }, process.env.JWT_SECRET, { expiresIn: '1h' })}`;

  const app = express();
  app.use(express.json());
  app.use('/api/admin/pickup', require('../routes/pickupAdmin.routes'));
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}/api/admin/pickup`;
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method, headers: { 'content-type': 'application/json', authorization: auth },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const ok = (r, label) => { assert.equal(r.status, 200, `${label}: ${JSON.stringify(r.body)}`); assert.equal(r.body.success, true); return r.body.data; };
  const rowOf = async (key, shop = ids.shopA) => {
    const d = ok(await call('GET', `${T}/branches/${shop}/variants?limit=200`), 'variants');
    return d.rows.find((r) => r.variantKey === key);
  };

  // ── config ────────────────────────────────────────────────────────────────
  const cfg = ok(await call('GET', '/config'), 'get config');
  assert.equal(cfg.minMarginMinor, 100000);
  assert.equal(cfg.feeEstimateBps, 150);
  assert.equal(cfg.feeEstimateCapMinor, 200000);
  assert.equal(cfg.shelfFreshDays, 7);
  assert.equal(await mongoose.connection.db.collection('pickupconfigs').countDocuments(), 0, 'reading config never writes');
  assert.equal((await call('PUT', '/config', { minMarginMinor: 1.5, reason: 'x' })).body.code, 'INVALID_CONFIG');
  assert.equal(ok(await call('PUT', '/config', { minMarginMinor: 100000, reason: 'Confirm D4 default' }), 'put config').minMarginMinor, 100000);
  // L5: the change and its audit row commit together — a failed audit write rolls the change back
  const AuditLogModel = require('../models/AuditLog');
  const realCreate = AuditLogModel.create;
  AuditLogModel.create = async () => { throw new Error('audit store down'); };
  try {
    assert.equal((await call('PUT', '/config', { minMarginMinor: 123400, reason: 'Should roll back' })).status, 500);
  } finally { AuditLogModel.create = realCreate; }
  assert.equal(ok(await call('GET', '/config'), 'config after rollback').minMarginMinor, 100000, 'no change without its audit row');

  // ── C1: fresh setup is off everywhere ────────────────────────────────────
  let ov = ok(await call('GET', T), 'overview');
  assert.deepEqual({ ...ov.vendor, name: undefined }, { enabled: false, active: true, name: undefined, enabledBranchCount: 0, branchCount: 2 });
  assert.ok(ov.branches.every((b) => b.state === 'off' && b.enabled === false));
  assert.deepEqual(ov.branches[0].openOrders, { unpaid: 0, paid: 0 });
  for (const k of ['shopId', 'name', 'warehouseId', 'address', 'hours', 'instructions', 'state', 'checks', 'counts', 'openOrders']) assert.ok(k in ov.branches[0], k);

  ov = ok(await call('PUT', `${T}/vendor`, { enabled: true, reason: 'Vendor signed pickup terms' }), 'vendor on');
  assert.equal(ov.vendor.enabled, true);
  assert.equal(ov.vendor.enabledBranchCount, 0, 'enabling a vendor enables no branch (C1-06)');
  assert.ok(ov.branches.every((b) => b.state === 'setup_needed'));

  // ── variants: nothing approved ───────────────────────────────────────────
  let v1 = await rowOf(keyV1);
  assert.equal(v1.posPriceMinor, N(20000));
  assert.equal(v1.stock, 10);
  assert.equal(v1.approval, 'not_approved');
  assert.deepEqual(v1.reasons, ['branch_off', 'not_approved']);
  assert.equal((await rowOf(keyMag)).stock, 3);

  const approveFirst = await call('PUT', `${A}/variants/${keyV1}/approval`, { status: 'approved', reason: 'try' });
  assert.equal(approveFirst.status, 409);
  assert.equal(approveFirst.body.code, 'PRICING_REQUIRED');

  // ── pricing preview == PUT result (E1) ───────────────────────────────────
  const terms = { model: 'commission_pct', ratePct: 7.5 };
  const preview = ok(await call('POST', `${A}/variants/${keyV1}/pricing/preview`, terms), 'preview');
  assert.deepEqual(preview, {
    pickupPriceMinor: N(20000), shelfPriceMinor: N(20000), vendorPayoutMinor: N(18500), commissionMinor: N(1500),
    feeEstimateMinor: N(300), netMarginMinor: N(1200), minMarginMinor: N(1000), cappedByShelf: false,
    eligible: false, reasons: ['branch_off', 'not_approved'],
  });
  assert.equal((await call('PUT', `${A}/variants/${keyV1}/pricing`, { ...terms, reason: 'x' })).body.code, 'VENDOR_ACCEPTANCE_REQUIRED');
  assert.equal((await call('PUT', `${A}/variants/${keyV1}/pricing`, { model: 'commission_pct', ratePct: 120, vendorAcceptedAt: new Date().toISOString(), reason: 'x' })).body.code, 'INVALID_PRICING');
  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/pricing`, { ...terms, vendorAcceptedAt: new Date(Date.now() - 864e5).toISOString(), reason: 'Signed 7.5% agreement' }), 'put pricing');
  for (const [pk, rk] of [['pickupPriceMinor', 'pickupPriceMinor'], ['vendorPayoutMinor', 'vendorPayoutMinor'], ['commissionMinor', 'commissionMinor'],
    ['feeEstimateMinor', 'feeEstimateMinor'], ['netMarginMinor', 'marginMinor'], ['cappedByShelf', 'cappedByShelf'], ['eligible', 'eligible'], ['reasons', 'reasons']]) {
    assert.deepEqual(v1[rk], preview[pk], `preview.${pk} == PUT row.${rk}`);
  }
  assert.equal(v1.agreement.version, 1);
  const capPreview = ok(await call('POST', `${A}/variants/${keyV1}/pricing/preview`, { model: 'trade_markup', tradeMinor: N(18500), ratePct: 8.2 }), 'cap preview');
  assert.equal(capPreview.cappedByShelf, true);
  assert.equal(capPreview.pickupPriceMinor, N(20000));

  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/approval`, { status: 'approved', reason: 'Checked shelf' }), 'approve');
  assert.equal(v1.approval, 'approved');
  assert.deepEqual(v1.reasons, ['branch_off']);

  // ── branch enable: blocked until every check passes ──────────────────────
  const blocked = await call('POST', `${A}/enable`, { reason: 'Go live' });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, 'BRANCH_CHECKS_FAILED');
  assert.deepEqual(blocked.body.checks.filter((c) => !c.ok).map((c) => c.key), ['address_verified', 'hours']);
  assert.equal((await call('POST', `${A}/verify-address`, { reason: 'x' })).body.code, 'ADDRESS_MISSING');

  const address = { line1: '12 Aminu Kano Crescent', city: 'Abuja', state: 'FCT', landmark: 'Opposite the park' };
  const hours = [1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '10:00', close: '20:00' }));
  assert.equal((await call('PUT', A, { hours: [{ day: 9, open: '10:00', close: '20:00' }], reason: 'x' })).body.code, 'VALIDATION_ERROR');
  let br = ok(await call('PUT', A, { address, hours, instructions: 'Ask at the till', windowMinutes: 120, reason: 'Branch details from vendor' }), 'branch put');
  assert.equal(br.addressVerifiedAt, null);
  br = ok(await call('POST', `${A}/verify-address`, { reason: 'Field visit' }), 'verify');
  assert.ok(br.addressVerifiedAt);
  br = ok(await call('POST', `${A}/enable`, { reason: 'All checks pass' }), 'enable');
  assert.equal(br.state, 'on');
  assert.ok(br.checks.every((c) => c.ok));
  assert.deepEqual(br.counts, { approved: 1, eligible: 1 });

  // ── C2: one approval never spreads ───────────────────────────────────────
  const eligible = ok(await call('GET', `${A}/variants?eligibility=eligible`), 'eligible filter');
  assert.deepEqual(eligible.rows.map((r) => r.variantKey), [keyV1]);
  assert.equal(eligible.total, 1);
  assert.deepEqual((await rowOf(keyMag)).reasons, ['not_approved']);
  assert.deepEqual((await rowOf(keyV1, ids.shopB)).reasons, ['branch_off', 'not_approved', 'insufficient_stock']);
  assert.equal(ok(await call('GET', `${A}/variants?eligibility=approved`), 'approved').total, 1);
  assert.equal(ok(await call('GET', `${A}/variants?eligibility=not_approved`), 'not_approved').total, 1);
  const paged = ok(await call('GET', `${A}/variants?limit=1&page=2`), 'paged');
  assert.equal(paged.rows.length, 1);
  assert.equal(paged.total, 2);
  assert.equal(paged.page, 2);
  assert.equal(paged.limit, 1);
  assert.equal(ok(await call('GET', `${A}/variants?q=magnum`), 'q').total, 0, 'q matches product name/sku');
  assert.equal(ok(await call('GET', `${A}/variants?q=shiraz`), 'q').total, 2);
  assert.equal((await call('GET', `${A}/variants?eligibility=bogus`)).status, 400);

  // ── 6-pack: separate variant, needs a manual shelf price (no live POS price) ─
  let pack = ok(await call('PUT', `${A}/variants/${keyPack}/shelf`, { priceMinor: N(108000), source: 'field_check', reason: 'Shelf tag photo' }), 'pack shelf');
  assert.equal(pack.packQty, 6);
  assert.equal(pack.posPriceMinor, null);
  assert.equal(pack.stock, 1);
  assert.equal(pack.shelf.priceMinor, N(108000));
  assert.deepEqual(pack.reasons, ['not_approved']);
  assert.equal((await call('PUT', `${A}/variants/${keyPack}/shelf`, { priceMinor: N(108000), source: 'guess', reason: 'x' })).status, 400);

  // ── promo + trade model: E4 → margin_below_min ───────────────────────────
  ok(await call('PUT', `${A}/variants/${keyV1}/shelf`, { priceMinor: N(20000), source: 'pos_record', promoMinor: N(19000), promoEndsAt: new Date(Date.now() + 864e5).toISOString(), reason: 'In-store promo' }), 'promo');
  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/pricing`, { model: 'trade_markup', tradeMinor: N(18500), ratePct: 8, vendorAcceptedAt: new Date().toISOString(), reason: 'Trade terms' }), 'trade');
  assert.equal(v1.agreement.version, 2);
  assert.equal(v1.pickupPriceMinor, N(19000));
  assert.equal(v1.marginMinor, N(215));
  assert.deepEqual(v1.reasons, ['margin_below_min']);
  // conflicting manual price vs live POS price → shelf_unverified
  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/shelf`, { priceMinor: N(21000), source: 'field_check', reason: 'Tag says 21k' }), 'conflict');
  assert.deepEqual(v1.reasons, ['shelf_unverified']);
  assert.equal(v1.shelf, null);
  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/shelf`, { priceMinor: N(20000), source: 'pos_record', reason: 'Matches till' }), 'clear promo');
  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/pricing`, { ...terms, vendorAcceptedAt: new Date().toISOString(), reason: 'Back to 7.5%' }), 'pct again');
  assert.equal(v1.eligible, true);

  // ── address change after verification breaks the check → setup_needed ────
  br = ok(await call('PUT', A, { address: { ...address, line1: '14 Aminu Kano Crescent' }, reason: 'Moved' }), 'move');
  assert.equal(br.addressVerifiedAt, null);
  assert.equal(br.state, 'setup_needed');
  assert.deepEqual((await rowOf(keyV1)).reasons, ['branch_off']);
  br = ok(await call('POST', `${A}/verify-address`, { reason: 'Re-checked' }), 'reverify');
  assert.equal(br.state, 'on');

  // ── C8-06: pausing one variant leaves the others alone ───────────────────
  v1 = ok(await call('PUT', `${A}/variants/${keyV1}/approval`, { status: 'paused', reason: 'Stock count' }), 'pause');
  assert.deepEqual(v1.reasons, ['paused']);
  assert.equal((await rowOf(keyPack)).approval, 'not_approved');
  ok(await call('PUT', `${A}/variants/${keyV1}/approval`, { status: 'approved', reason: 'Resume' }), 'resume');

  // ── POS promotion fail-closed: an active till promo makes pos_live unverified ─
  await db.collection('tenants').updateOne({ _id: ids.tenant }, { $set: { 'posSettings.promotions': [{ name: 'Weekend 5%', active: true, availableOn: { pos: true }, applyTo: { products: [], categories: [], brands: [] }, type: 'pct', value: 5 }] } });
  assert.deepEqual((await rowOf(keyMag)).reasons, ['not_approved', 'shelf_unverified']);
  assert.equal((await rowOf(keyMag)).posPriceMinor, null);
  await db.collection('tenants').updateOne({ _id: ids.tenant }, { $set: { 'posSettings.promotions.0.applyTo.products': [oid()] } });
  assert.deepEqual((await rowOf(keyMag)).reasons, ['not_approved'], 'a promo scoped to another product does not apply');
  await db.collection('tenants').updateOne({ _id: ids.tenant }, { $set: { 'posSettings.promotions': [] } });

  // ── tenant isolation ─────────────────────────────────────────────────────
  const foreignShop = await call('GET', `${T}/branches/${ids.shopC}/variants`);
  assert.equal(foreignShop.status, 404);
  assert.equal(foreignShop.body.code, 'BRANCH_NOT_FOUND');
  const foreignVariant = await call('PUT', `${A}/variants/${ids.otherSp}:${ids.otherSize}:1/approval`, { status: 'paused', reason: 'x' });
  assert.equal(foreignVariant.status, 404);
  assert.equal(foreignVariant.body.code, 'VARIANT_NOT_FOUND');
  assert.equal((await call('PUT', `${A}/variants/not-a-key/approval`, { status: 'paused', reason: 'x' })).status, 404);
  assert.equal((await call('GET', `/tenants/${oid()}`)).status, 404);
  assert.equal(await require('../models/PickupVariant').countDocuments({ tenant: ids.other }), 0);

  // ── C8: disable keeps existing reservations, reports open counts ─────────
  const Res = require('../models/PickupReservation');
  const resBase = { tenant: ids.tenant, shopId: String(ids.shopA), warehouse: ids.whA, customer: oid(), totalMinor: N(20000), items: [] };
  await Res.create([
    { ...resBase, number: 'DH-PU-00001', state: 'confirmed_held' },
    { ...resBase, number: 'DH-PU-00002', state: 'awaiting_payment' },
    { ...resBase, number: 'DH-PU-00003', state: 'paid_uncollected' },
    { ...resBase, number: 'DH-PU-00004', state: 'collected' },
  ]);
  const off = ok(await call('POST', `${A}/disable`, { reason: 'Vendor asked to pause' }), 'disable');
  assert.deepEqual([off.unpaid, off.awaitingPayment, off.paid], [1, 1, 1]);
  assert.equal(off.branch.state, 'off');
  assert.equal(await Res.countDocuments({ tenant: ids.tenant }), 4, 'existing reservations remain');
  ov = ok(await call('GET', T), 'overview after');
  assert.deepEqual(ov.branches.find((b) => b.shopId === String(ids.shopA)).openOrders, { unpaid: 2, paid: 1 });

  // ── audit ────────────────────────────────────────────────────────────────
  const audit = ok(await call('GET', `${T}/audit?limit=100`), 'audit');
  const actions = audit.rows.map((r) => r.action);
  for (const a of ['PICKUP_VENDOR_ENABLE', 'PICKUP_PRICING_UPDATE', 'PICKUP_VARIANT_APPROVE', 'PICKUP_VARIANT_PAUSE', 'PICKUP_BRANCH_UPDATE',
    'PICKUP_BRANCH_ADDRESS_VERIFY', 'PICKUP_BRANCH_ENABLE', 'PICKUP_BRANCH_DISABLE', 'PICKUP_SHELF_UPDATE']) assert.ok(actions.includes(a), a);
  const row = audit.rows.find((r) => r.action === 'PICKUP_PRICING_UPDATE');
  assert.deepEqual(Object.keys(row).sort(), ['action', 'actor', 'after', 'at', 'before', 'id', 'reason', 'result', 'shopId', 'variantKey'].sort());
  assert.deepEqual(row.actor, { id: String(ids.admin), name: 'Ada Admin', role: 'super_admin' });
  assert.equal(row.shopId, String(ids.shopA));
  assert.equal(row.variantKey, keyV1);
  assert.ok(row.reason);
  const failedEnable = audit.rows.find((r) => r.action === 'PICKUP_BRANCH_ENABLE' && r.result === 'failure');
  assert.ok(failedEnable, 'failed enable attempts are audited');
  assert.equal(audit.nextBefore, null);
  const page1 = ok(await call('GET', `${T}/audit?limit=2`), 'audit p1');
  assert.equal(page1.rows.length, 2);
  assert.ok(page1.nextBefore);
  const page2 = ok(await call('GET', `${T}/audit?limit=2&before=${encodeURIComponent(page1.nextBefore)}`), 'audit p2');
  assert.ok(page2.rows.every((r) => new Date(r.at) < new Date(page1.nextBefore)));
  const shopOnly = ok(await call('GET', `${T}/audit?shopId=${ids.shopB}`), 'audit shop');
  assert.equal(shopOnly.rows.length, 0);
  const byAction = ok(await call('GET', `${T}/audit?action=PICKUP_VARIANT_PAUSE`), 'audit action');
  assert.ok(byAction.rows.length >= 1 && byAction.rows.every((r) => r.action === 'PICKUP_VARIANT_PAUSE'));
  const otherAudit = ok(await call('GET', `/tenants/${ids.other}/audit`), 'other audit');
  assert.equal(otherAudit.rows.length, 0, 'audit is tenant-scoped');
});

test('pickup model invariants (local Mongo)', { skip, timeout: 60000 }, async (t) => {
  assert.match(HOST, LOCAL);
  await mongoose.connect(`${HOST}/drinks_pickup_test_${process.pid}_m?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  t.after(async () => { try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); } });
  const Attempt = require('../models/PickupPaymentAttempt');
  const Ledger = require('../models/PickupLedgerEntry');
  const Event = require('../models/PickupReservationEvent');
  const Suspense = require('../models/PickupSuspense');
  for (const M of [Attempt, Ledger, Event, Suspense]) await M.createIndexes();
  const reservation = oid();
  const tenant = oid();
  const attempt = (ref, state = 'pending') => ({ reservation, tenant, shopId: 'a'.repeat(24), revision: 1, provider: 'stub', reference: `dhp-${ref}`, amountMinor: N(20000), state, expiresAt: new Date(Date.now() + 9e5) });

  // one live attempt per reservation
  await Attempt.create(attempt('aaaaaaaa1'));
  await assert.rejects(Attempt.create(attempt('aaaaaaaa2')), /E11000/);
  await Attempt.create(attempt('aaaaaaaa3', 'failed'));
  await assert.rejects(Attempt.create(attempt('aaaaaaaa4', 'uncertain')), /E11000/);
  await assert.rejects(Attempt.create({ ...attempt('x'), amountMinor: 10.5 }), /kobo|reference/i);

  // ledger: unique idempotencyKey, one dh_commission per reservation, append-only, null fee only
  const entry = (kind, key, amountMinor = N(1500)) => ({ reservation, tenant, shopId: 'a'.repeat(24), kind, amountMinor, idempotencyKey: key });
  const c1 = await Ledger.create(entry('dh_commission', 'k1'));
  await assert.rejects(Ledger.create(entry('dh_commission', 'k2')), /E11000/);
  await assert.rejects(Ledger.create(entry('customer_payment', 'k1', N(20000))), /E11000/);
  await Ledger.create({ ...entry('dh_commission_reversal', 'k3', -N(1500)), reversalOf: c1._id });
  await Ledger.create(entry('provider_fee', 'k4', null));
  await assert.rejects(Ledger.create(entry('vendor_payout_payable', 'k5', null)), /amountMinor/);
  await assert.rejects(Ledger.updateOne({ _id: c1._id }, { $set: { amountMinor: 1 } }), /append-only/);
  await assert.rejects(Ledger.deleteOne({ _id: c1._id }), /append-only/);

  // events append-only, unique seq
  const ev = { tenant, shopId: 'a'.repeat(24), reservation, seq: 1, action: 'create', actor: { kind: 'customer' } };
  await Event.create(ev);
  await assert.rejects(Event.create(ev), /E11000/);
  await assert.rejects(Event.updateOne({ reservation }, { $set: { reason: 'x' } }), /append-only/);

  // suspense unique per provider + reference
  await Suspense.create({ provider: 'stub', reference: 'dhp-zzzzzzzz', kind: 'late' });
  await assert.rejects(Suspense.create({ provider: 'stub', reference: 'dhp-zzzzzzzz', kind: 'duplicate' }), /E11000/);
});
