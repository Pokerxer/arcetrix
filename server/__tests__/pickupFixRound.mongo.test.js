'use strict';
// Inspect & Pay at Pickup — 2026-12-15 fix round:
//  - lazy expiry (expireDue) so expiry works without a scheduler (Vercel serverless)
//  - no new payment link while a payment review (suspense) is still open (QA X14 finding 1)
//  - pickup sale Order: unit COST in vendorPriceAtPurchase, first name only (L8)
//  - pickup sale journal = marketplace pattern, never a till tender; posted after settlement
// LOCAL Mongo only: PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port>. Fictional data.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const HOST = process.env.PICKUP_TEST_MONGO_URI ? process.env.PICKUP_TEST_MONGO_URI.replace(/\/+$/, '') : null;
const skip = !HOST ? 'set PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (local replica set only)' : false;
const oid = () => new mongoose.Types.ObjectId();

test('orderPostings: a pickup sale posts the marketplace pattern, not a till tender', () => {
  const { orderPostings } = require('../services/accounting.orders');
  const tenant = oid();
  const order = { source: 'pos', channel: 'pickup', settlementOwner: 'platform', paymentMethod: 'card', tenant, totalAmount: 20000,
    items: [{ tenant, quantity: 2, itemSubtotal: 20000, tenantRevenueShare: 18000, platformCommission: 2000, vendorPriceAtPurchase: 6000 }] };
  const entries = orderPostings(order);
  const rev = entries.find((e) => e.entryType === 'sales_revenue');
  assert.deepEqual(rev.lines, [
    { account: '1300', debit: 18000, credit: 0 },
    { account: '6500', debit: 2000, credit: 0 },
    { account: '4000', debit: 0, credit: 20000 },
  ]);
  assert.ok(!rev.lines.some((l) => l.account === '1100' || l.account === '1000'), 'never a bank/cash tender');
  const cogs = entries.find((e) => e.entryType === 'cogs');
  assert.deepEqual(cogs.lines, [{ account: '5000', debit: 12000, credit: 0 }, { account: '1200', debit: 0, credit: 12000 }]);
});

test('pickup fix round (local Mongo)', { skip, timeout: 120000 }, async (t) => {
  assert.match(HOST, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const env = { PICKUP_FEATURE_ENABLED: 'true', PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test' };
  const prev = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  await mongoose.connect(`${HOST}/drinks_pickup_fixround_${process.pid}?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });
  const PickupReservation = require('../models/PickupReservation');
  const PickupSuspense = require('../models/PickupSuspense');
  const Order = require('../models/Order');
  for (const M of [PickupReservation, PickupSuspense, require('../models/PickupReservationEvent'), require('../models/PickupPaymentAttempt'), Order]) await M.createIndexes();
  const { expireDue } = require('../services/pickup/expiry');
  const db = mongoose.connection.db;
  const tenant = oid(); const warehouse = oid(); const sp = oid(); const size = oid(); const product = oid(); const customer = oid();
  const shopId = String(oid());
  let n = 10000;
  const line = { lineId: 'l1', subProduct: sp, size, name: 'Test Shiraz', sizeLabel: '75cl', packQty: 1, quantity: 2,
    unitPriceMinor: 1000000, lineTotalMinor: 2000000, vendorPayoutMinor: 1800000, commissionMinor: 200000 };
  const mk = (over) => PickupReservation.create({ number: `DH-PU-${n++}`, tenant, shopId, warehouse, customer, customerFirstName: 'Ngozi',
    revision: 1, items: [line], totalMinor: 2000000, state: 'reserved_unconfirmed', ...over });

  await t.test('lazy expiry: an overdue unconfirmed reservation expires on read; a current one is untouched', async () => {
    const past = new Date(Date.now() - 60000); const future = new Date(Date.now() + 3600000);
    const overdue = await mk({ confirmDeadline: past });
    const current = await mk({ confirmDeadline: future });
    assert.equal(await expireDue({ _id: current._id }), false);
    assert.equal(await expireDue({ _id: overdue._id }), true);
    assert.equal((await PickupReservation.findById(overdue._id).lean()).state, 'expired_unpaid');
    assert.equal((await PickupReservation.findById(current._id).lean()).state, 'reserved_unconfirmed');
    // customer-scoped list read catches every overdue row of that customer only
    const other = await mk({ confirmDeadline: past, customer: oid() });
    const mine2 = await mk({ confirmDeadline: past });
    await expireDue({ customer });
    assert.equal((await PickupReservation.findById(mine2._id).lean()).state, 'expired_unpaid');
    assert.equal((await PickupReservation.findById(other._id).lean()).state, 'reserved_unconfirmed');
  });

  await t.test('no new payment link while a payment review is open; allowed once it is resolved', async () => {
    const pos = require('../services/pickup/pos');
    const r = await mk({ state: 'confirmed_held', holdState: 'released', holdExpiresAt: new Date(Date.now() + 3600000) });
    const sus = await PickupSuspense.create({ provider: 'stub', reference: `dhp-late-${n}`, kind: 'late', reservation: r._id, tenant, state: 'open', amountMinor: 2000000, currency: 'NGN' });
    const req = { tenant: { _id: tenant }, pickupShopId: shopId, user: { _id: oid() }, body: { channel: 'qr' } };
    await assert.rejects(pos.paymentLink(req, String(r._id)), (e) => e.statusCode === 409 && e.code === 'PAYMENT_UNDER_REVIEW');
    await PickupSuspense.updateOne({ _id: sus._id }, { $set: { state: 'refunded' } });
    // resolved → the suspense rule no longer blocks (it may fail later on the price check, which is fine here)
    await assert.rejects(pos.paymentLink(req, String(r._id)), (e) => e.code !== 'PAYMENT_UNDER_REVIEW');
  });

  await t.test('sale Order: unit cost from Size.costPrice × packQty, first name only, journal posted as marketplace', async () => {
    await db.collection('sizes').insertOne({ _id: size, tenant, subproduct: sp, size: '75cl', costPrice: 6000 });
    await db.collection('subproducts').insertOne({ _id: sp, tenant, product, costPrice: 5000 });
    await db.collection('tenants').insertOne({ _id: tenant, name: 'Fix Round Wines', status: 'approved', isActive: true });
    const { _buildOrder, postSaleJournal } = require('../services/pickup/settlement');
    const r = await mk({ state: 'paid', paidAt: new Date() });
    const subjects = new Map([[String(sp), product]]);
    subjects.unitCost = (l) => 6000 * (l.packQty || 1);
    const order = _buildOrder(r.toObject(), subjects);
    assert.equal(order.items[0].vendorPriceAtPurchase, 6000);
    assert.equal(order.items[0].tenantRevenueShare, 18000);
    assert.equal(order.paymentDetails.customer.firstName, 'Ngozi');
    assert.equal(order.paymentDetails.customer.lastName, undefined);
    await order.save(); // deferAccounting: nothing posted yet
    await PickupReservation.updateOne({ _id: r._id }, { $set: { saleRef: order._id } });
    assert.notEqual((await Order.findById(order._id).lean()).accountingStatus, 'posted');
    assert.equal(await postSaleJournal(r._id), true);
    const saved = await Order.findById(order._id).lean();
    assert.equal(saved.accountingStatus, 'posted', saved.accountingIssue);
    const entries = await db.collection('journalentries').find({ refDoc: order._id }).toArray();
    assert.deepEqual(entries.map((e) => e.entryType).sort(), ['cogs', 'sales_revenue']);
    assert.equal(await postSaleJournal(r._id), false, 'second call is a no-op');
    assert.equal(await db.collection('journalentries').countDocuments({ refDoc: order._id }), 2);
    // tenant projection: no email, first name only
    const view = require('../services/orderAccess').project({ ...saved, user: { _id: customer, firstName: 'Ngozi', lastName: 'Okafor', email: 'n@example.test' } }, { role: 'tenant_admin', tenant });
    assert.equal(JSON.stringify(view).includes('Okafor'), false);
    assert.equal(JSON.stringify(view).includes('n@example.test'), false);
    assert.equal(view.customer.firstName, 'Ngozi');
  });
});
