'use strict';
// Pickup customer emails through the real appendEvent hook (C4-03, C4-06).
// LOCAL Mongo replica set only (transactions): PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port>.
// sendEmail is replaced by an in-memory stub via notifications.setSender — no mail is ever sent.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const explicit = process.env.PICKUP_TEST_MONGO_URI;
const HOST = explicit ? explicit.replace(/\/+$/, '') : null;
const skip = !HOST ? 'set PICKUP_TEST_MONGO_URI=mongodb://127.0.0.1:<port> (local replica set only)' : false;

const oid = () => new mongoose.Types.ObjectId();

test('pickup notifications (local Mongo)', { skip, timeout: 120000 }, async (t) => {
  assert.match(HOST, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+$/, 'only runs against a local mongod');
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  await mongoose.connect(`${HOST}/drinks_pickup_notify_${process.pid}?directConnection=true`, { serverSelectionTimeoutMS: 5000, autoIndex: false });
  const notifications = require('../services/pickup/notifications');
  const { appendEvent } = require('../services/pickup/events');
  const PickupReservation = require('../models/PickupReservation');
  const PickupReservationEvent = require('../models/PickupReservationEvent');
  const { PickupNotification } = notifications;
  t.after(async () => {
    notifications.setSender(null);
    try { await notifications.flush(); await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    process.env.NODE_ENV = prevEnv;
  });
  for (const M of [PickupReservation, PickupReservationEvent, PickupNotification]) await M.createIndexes();

  let sent = [];
  let reply = () => ({ success: true, messageId: 'stub' });
  notifications.setSender(async (opts) => { sent.push(opts); return reply(opts); });
  const reset = () => { sent = []; reply = () => ({ success: true, messageId: 'stub' }); };

  // ── fixture: two tenants; Funmi has an email, Nobody has none ──────────────
  const db = mongoose.connection.db;
  const ids = { tenant: oid(), other: oid(), shop: oid(), otherShop: oid(), wh: oid(), funmi: oid(), nomail: oid(), sp: oid(), size: oid() };
  await db.collection('tenants').insertMany([
    { _id: ids.tenant, name: 'Harbourline Wines', posSettings: { shops: [{ _id: ids.shop, name: 'Wuse 2', warehouse: ids.wh, active: true }] } },
    { _id: ids.other, name: 'Control Vendor', posSettings: { shops: [{ _id: ids.otherShop, name: 'Control Shop', active: true }] } },
  ]);
  await db.collection('pickupbranches').insertMany([
    { tenant: ids.tenant, shopId: String(ids.shop), address: { line1: '12 Aminu Kano Cres', city: 'Abuja', state: 'FCT' } },
    { tenant: ids.other, shopId: String(ids.shop), address: { line1: 'WRONG TENANT ADDRESS', city: 'Lagos' } },
  ]);
  await db.collection('users').insertMany([
    { _id: ids.funmi, firstName: 'Funmi', lastName: 'Adeyemi-Secret', email: 'funmi@example.test', phone: '+2340000000' },
    { _id: ids.nomail, firstName: 'Nobody', lastName: 'X' },
  ]);
  let seq = 0;
  async function reservation(over = {}) {
    seq += 1;
    const doc = {
      _id: oid(), number: `DH-PU-${String(90000 + seq)}`, tenant: ids.tenant, shopId: String(ids.shop), warehouse: ids.wh,
      customer: ids.funmi, customerFirstName: 'Funmi', state: 'reserved_unconfirmed', revision: 1, eventSeq: 0,
      items: [{ lineId: 'l1', subProduct: ids.sp, size: ids.size, packQty: 1, name: 'Shiraz', quantity: 1, unitPriceMinor: 2500000, lineTotalMinor: 2500000, vendorPayoutMinor: 2000000, commissionMinor: 500000 }],
      totalMinor: 2500000, currency: 'NGN', holdState: 'none', pickupWindow: { start: null, end: null },
      createdAt: new Date(), updatedAt: new Date(), ...over,
    };
    await db.collection('pickupreservations').insertOne(doc);
    return doc;
  }
  async function inTxn(fn, { abort = false } = {}) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => { await fn(session); if (abort) throw new Error('rollback'); });
    } catch (err) { if (!abort) throw err; } finally { await session.endSession(); }
  }
  const rows = (r) => PickupNotification.find({ reservation: r._id }).lean();

  await t.test('C4-03: confirm inside a committed transaction mails once, after commit', async () => {
    reset();
    const r = await reservation({ state: 'confirmed_held', pickupWindow: { start: new Date(), end: new Date(Date.now() + 7200000) } });
    let sentBeforeCommit = null;
    await inTxn(async (session) => {
      await appendEvent(r, { action: 'confirm', from: 'reserved_unconfirmed', to: 'confirmed_held', actor: { kind: 'pos_user' } }, session);
      await new Promise((res) => setTimeout(res, 50));
      sentBeforeCommit = sent.length;
    });
    assert.equal(sentBeforeCommit, 0, 'nothing is sent while the transaction is open');
    await notifications.flush();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'funmi@example.test');
    assert.match(sent[0].subject, /confirmed/);
    assert.ok(sent[0].html.includes('12 Aminu Kano Cres'), 'own-tenant branch address');
    assert.ok(!sent[0].html.includes('WRONG TENANT ADDRESS'), 'never another tenant\'s branch');
    assert.ok(sent[0].html.includes(`/my-account/pickup/${r._id}`));
    assert.ok(!sent[0].html.includes('Adeyemi-Secret') && !sent[0].text.includes('Adeyemi-Secret'), 'first name only');
    const [row] = await rows(r);
    assert.equal(row.status, 'sent'); assert.equal(row.kind, 'confirmed'); assert.ok(row.notifiedAt);

    // Retrying delivery for the same event never double-sends.
    const ev = await PickupReservationEvent.findOne({ reservation: r._id, action: 'confirm' }).lean();
    assert.equal(await notifications.deliver(ev._id), 'duplicate');
    assert.equal(await notifications.deliver(ev._id), 'duplicate');
    assert.equal(sent.length, 1);
  });

  await t.test('aborted transaction: no email, no notification row', async () => {
    reset();
    const r = await reservation();
    await inTxn(async (session) => {
      await appendEvent(r, { action: 'confirm', from: 'reserved_unconfirmed', to: 'confirmed_held', actor: { kind: 'pos_user' } }, session);
    }, { abort: true });
    await notifications.flush();
    assert.equal(sent.length, 0);
    assert.equal((await rows(r)).length, 0);
    assert.equal(await PickupReservationEvent.countDocuments({ reservation: r._id }), 0);
  });

  await t.test('C4-06: decline mails the cashier reason + note', async () => {
    reset();
    const r = await reservation({ state: 'declined', declineReason: 'other', declineNote: 'Fridge failed overnight' });
    await inTxn((session) => appendEvent(r, { action: 'decline', from: 'reserved_unconfirmed', to: 'declined', actor: { kind: 'pos_user' }, reason: 'other: Fridge failed overnight' }, session));
    await notifications.flush();
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /declined/);
    assert.ok(sent[0].text.includes('Note from the branch: Fridge failed overnight'));
    assert.ok(sent[0].text.includes('not been charged'));
  });

  await t.test('expired_unpaid via the real expiry sweep mails; paid → paid_uncollected does not', async () => {
    reset();
    const { runExpiry } = require('../services/pickup/expiry');
    const r = await reservation({ confirmDeadline: new Date(Date.now() - 60000) });
    const paidR = await reservation({ state: 'paid', pickupWindow: { start: new Date(Date.now() - 9e7), end: new Date(Date.now() - 9e7) } });
    await runExpiry({ now: new Date() });
    await notifications.flush();
    assert.equal((await PickupReservation.findById(r._id).lean()).state, 'expired_unpaid');
    assert.equal((await PickupReservation.findById(paidR._id).lean()).state, 'paid_uncollected');
    assert.equal(sent.length, 1, 'only the unpaid expiry mails');
    assert.match(sent[0].subject, new RegExp(`${r.number} expired`));
    assert.equal((await rows(paidR)).length, 0);
  });

  await t.test('paid receipt and refund_pending (outside a transaction too)', async () => {
    reset();
    const saleId = oid();
    await db.collection('orders').insertOne({ _id: saleId, tenant: ids.tenant, orderNumber: 'DH-PU-RECEIPT-S' });
    const r = await reservation({ state: 'paid', saleRef: saleId });
    await inTxn((session) => appendEvent(r, { action: 'payment_verified', from: 'awaiting_payment', to: 'paid', actor: { kind: 'gateway' }, paymentReference: 'dhp-ref-1', amounts: { customerTotal: 2500000, vendorPayout: 2000000, platformMargin: 500000, currency: 'NGN' } }, session));
    const r2 = await reservation({ state: 'refund_pending' });
    await appendEvent(r2, { action: 'payment_unfulfillable', from: 'awaiting_payment', to: 'refund_pending', actor: { kind: 'gateway' }, paymentReference: 'dhp-ref-2' });
    await notifications.flush();
    assert.equal(sent.length, 2);
    const receipt = sent.find((m) => m.subject.startsWith('Receipt'));
    for (const s of [r.number, 'Receipt number: DH-PU-RECEIPT-S', 'dhp-ref-1', 'Harbourline Wines — Wuse 2', '₦25,000.00']) assert.ok(receipt.text.includes(s), s);
    assert.ok(sent.find((m) => m.subject.startsWith('Refund in progress')).text.includes('₦25,000.00'));
  });

  await t.test('non-customer events never mail (scan, code_issue, cancel, handover)', async () => {
    reset();
    const r = await reservation({ state: 'confirmed_held' });
    for (const action of ['scan', 'code_issue', 'handover', 'collected', 'cancel']) await appendEvent(r, { action, actor: { kind: 'pos_user' } });
    await notifications.flush();
    assert.equal(sent.length, 0);
    assert.equal((await rows(r)).length, 0);
  });

  await t.test('customer without an email: skipped, recorded, nothing sent', async () => {
    reset();
    const r = await reservation({ customer: ids.nomail, state: 'confirmed_held' });
    await appendEvent(r, { action: 'confirm', from: 'reserved_unconfirmed', to: 'confirmed_held', actor: { kind: 'pos_user' } });
    await notifications.flush();
    assert.equal(sent.length, 0);
    const [row] = await rows(r);
    assert.equal(row.status, 'skipped'); assert.equal(row.reason, 'no_email');
  });

  await t.test('sendEmail {success:false} or throwing: state change stands, failed row retried at most MAX_ATTEMPTS', async () => {
    reset();
    reply = () => ({ success: false, error: 'Mail transport unavailable' });
    const r = await reservation({ state: 'declined', declineReason: 'out_of_stock' });
    await inTxn((session) => appendEvent(r, { action: 'decline', from: 'reserved_unconfirmed', to: 'declined', actor: { kind: 'pos_user' }, reason: 'out_of_stock' }, session));
    await notifications.flush();
    assert.equal(await PickupReservationEvent.countDocuments({ reservation: r._id, action: 'decline' }), 1, 'event committed despite failed mail');
    let [row] = await rows(r);
    assert.equal(row.status, 'failed'); assert.equal(row.attempts, 1); assert.match(row.error, /transport/);

    reply = () => { throw new Error('smtp exploded'); };
    assert.equal(await notifications.deliver(row.event), 'failed');
    [row] = await rows(r);
    assert.equal(row.attempts, 2); assert.match(row.error, /smtp exploded/);

    reply = () => ({ success: true });
    assert.equal(await notifications.deliver(row.event), 'sent');
    assert.equal(await notifications.deliver(row.event), 'duplicate', 'a sent row is never re-sent');
    [row] = await rows(r);
    assert.equal(row.status, 'sent'); assert.equal(row.attempts, 3);
    assert.equal(sent.length, 3, 'two failed attempts + one success');

    // A row that failed MAX_ATTEMPTS times stops retrying.
    reset();
    reply = () => ({ success: false, error: 'down' });
    const r2 = await reservation({ state: 'declined', declineReason: 'shop_closing' });
    const ev = await appendEvent(r2, { action: 'decline', from: 'reserved_unconfirmed', to: 'declined', actor: { kind: 'pos_user' }, reason: 'shop_closing' });
    await notifications.flush();
    assert.equal(await notifications.deliver(ev._id), 'failed');
    assert.equal(await notifications.deliver(ev._id), 'failed');
    assert.equal(await notifications.deliver(ev._id), 'duplicate');
    assert.equal(sent.length, notifications.MAX_ATTEMPTS);
  });

  await t.test('concurrent deliveries of one event send exactly once', async () => {
    reset();
    const r = await reservation({ state: 'confirmed_held' });
    notifications.setSender(null); // append without auto-delivery, then race deliveries by hand
    const ev = await appendEvent(r, { action: 'confirm', from: 'reserved_unconfirmed', to: 'confirmed_held', actor: { kind: 'pos_user' } });
    notifications.setSender(async (opts) => { sent.push(opts); await new Promise((res) => setTimeout(res, 20)); return reply(opts); });
    const out = await Promise.all(Array.from({ length: 5 }, () => notifications.deliver(ev._id)));
    assert.equal(out.filter((s) => s === 'sent').length, 1);
    assert.equal(out.filter((s) => s === 'duplicate').length, 4);
    assert.equal(sent.length, 1);
  });
});
