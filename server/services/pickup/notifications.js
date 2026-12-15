'use strict';
// Customer email notifications for pickup reservations (C4-03, C4-06).
//
// One hook point: events.appendEvent() calls schedule(eventDoc, session) after
// it writes a PickupReservationEvent. Contract:
//   - Fire-and-forget AFTER COMMIT. When the event was written inside a
//     transaction, nothing happens until the session ends; then the event is
//     re-read OUTSIDE the session. If it is not there, the transaction aborted
//     (or withTransaction retried with a new event) and nothing is sent.
//   - Never throws, never blocks or rolls back the state change.
//   - Idempotent per (reservation, event): a unique PickupNotification row is
//     claimed before sending. A row already `sent`, `sending` or `skipped` is
//     never sent again; only a `failed` row may be retried (MAX_ATTEMPTS).
//   - No email address → row `skipped` (reason no_email). First name only.
//   - The pickup code / QR is never in an email (see pickupEmails.js).
//   - NODE_ENV=test with no injected sender → does nothing at all (no DB, no
//     mail), so other pickup tests are unaffected and tests can never mail.
const mongoose = require('mongoose');
const { buildPickupEmail } = require('./pickupEmails');

// event.action (+ event.to) → email kind. Only these send.
const EVENT_EMAIL = Object.freeze({
  confirm: 'confirmed',               // reserved_unconfirmed → confirmed_held
  decline: 'declined',                // → declined (cashier's reason)
  expire: 'expired',                  // → expired_unpaid only (paid → paid_uncollected does NOT mail)
  payment_verified: 'paid',           // awaiting_payment → paid (receipt)
  payment_unfulfillable: 'refund_pending', // awaiting_payment → refund_pending
});
const EXPECTED_TO = Object.freeze({
  confirmed: 'confirmed_held', declined: 'declined', expired: 'expired_unpaid', paid: 'paid', refund_pending: 'refund_pending',
});
const MAX_ATTEMPTS = 3;

function kindFor(event) {
  if (!event) return null;
  const kind = EVENT_EMAIL[event.action] || null;
  if (!kind) return null;
  if (event.to && event.to !== EXPECTED_TO[kind]) return null;
  return kind;
}

// ── idempotency record ──────────────────────────────────────────────────────
// Lives here (not server/models/) because this agent owns only the pickup
// notification files; move to server/models/PickupNotification.js if wanted.
const { Schema } = mongoose;
const notificationSchema = new Schema({
  tenant: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
  reservation: { type: Schema.Types.ObjectId, ref: 'PickupReservation', required: true },
  event: { type: Schema.Types.ObjectId, ref: 'PickupReservationEvent', required: true },
  kind: { type: String, required: true },
  channel: { type: String, enum: ['email'], default: 'email' },
  status: { type: String, enum: ['sending', 'sent', 'failed', 'skipped'], required: true },
  reason: { type: String, default: null }, // skipped: no_email | no_customer
  attempts: { type: Number, default: 1 },
  error: { type: String, default: null },
  notifiedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });
notificationSchema.index({ reservation: 1, event: 1, channel: 1 }, { unique: true });
notificationSchema.index({ status: 1, updatedAt: 1 });
const PickupNotification = mongoose.models.PickupNotification
  || mongoose.model('PickupNotification', notificationSchema);

// ── sender (injectable for tests) ───────────────────────────────────────────
let injectedSender = null;
function setSender(fn) { injectedSender = typeof fn === 'function' ? fn : null; }
function currentSender() {
  if (injectedSender) return injectedSender;
  if (process.env.NODE_ENV === 'test') return null; // tests never mail
  return (opts) => require('../email.service').sendEmail(opts);
}

const pending = new Set();
const track = (p) => { pending.add(p); p.finally(() => pending.delete(p)); return p; };
/** Test helper: wait until every scheduled notification has finished. */
async function flush() { while (pending.size) await Promise.allSettled([...pending]); }

const log = (msg, err) => console.warn(`[pickup-notify] ${msg}${err ? `: ${err.message || err}` : ''}`);

// ── claim → send → record ───────────────────────────────────────────────────
async function claim(base) {
  try {
    await PickupNotification.create([{ ...base, status: 'sending', attempts: 1 }]);
    return true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
    const retry = await PickupNotification.findOneAndUpdate(
      { reservation: base.reservation, event: base.event, channel: 'email', status: 'failed', attempts: { $lt: MAX_ATTEMPTS } },
      { $set: { status: 'sending', error: null }, $inc: { attempts: 1 } },
      { returnDocument: 'after' },
    ).lean();
    return Boolean(retry);
  }
}

const finish = (base, set) => PickupNotification.updateOne(
  { reservation: base.reservation, event: base.event, channel: 'email' }, { $set: set },
);

async function loadContext(reservation, event) {
  const User = require('../../models/User');
  const Tenant = require('../../models/Tenant');
  const PickupBranch = require('../../models/PickupBranch');
  const [user, tenant, branch] = await Promise.all([
    User.findById(reservation.customer).select('email firstName').lean(),
    Tenant.findById(reservation.tenant).select('name posSettings.shops').lean(),
    PickupBranch.findOne({ tenant: reservation.tenant, shopId: reservation.shopId }).select('address').lean(),
  ]);
  const shop = (tenant?.posSettings?.shops || []).find((s) => String(s._id) === String(reservation.shopId));
  let saleNumber = null;
  if (reservation.saleRef) {
    const Order = require('../../models/Order');
    const sale = await Order.findOne({ _id: reservation.saleRef, tenant: reservation.tenant }).select('orderNumber').lean().catch(() => null);
    saleNumber = sale?.orderNumber || null;
  }
  return {
    user,
    ctx: {
      reservationId: String(reservation._id),
      number: reservation.number,
      firstName: (user?.firstName || reservation.customerFirstName || '').trim().split(/\s+/)[0] || '',
      tenantName: tenant?.name || '',
      branchName: shop?.name || '',
      address: branch?.address || null,
      pickupWindow: reservation.pickupWindow || null,
      totalMinor: Number.isSafeInteger(event.amounts?.customerTotal) ? event.amounts.customerTotal : reservation.totalMinor,
      declineReason: reservation.declineReason || null,
      declineNote: reservation.declineNote || null,
      saleNumber,
      paymentReference: event.paymentReference || null,
    },
  };
}

/**
 * Send the email for one committed event. Returns a status string; never throws.
 * Exported for tests and for a future retry sweep.
 */
async function deliver(eventId) {
  const send = currentSender();
  if (!send) return 'disabled';
  try {
    const PickupReservationEvent = require('../../models/PickupReservationEvent');
    const PickupReservation = require('../../models/PickupReservation');
    const event = await PickupReservationEvent.findById(eventId).lean(); // outside any session = committed only
    if (!event) return 'not_committed';
    const kind = kindFor(event);
    if (!kind) return 'not_notifiable';
    const reservation = await PickupReservation.findOne({ _id: event.reservation, tenant: event.tenant }).lean();
    if (!reservation) return 'no_reservation';
    const base = { tenant: event.tenant, reservation: event.reservation, event: event._id, kind, channel: 'email' };
    if (!(await claim(base))) return 'duplicate';

    const { user, ctx } = await loadContext(reservation, event);
    const to = typeof user?.email === 'string' ? user.email.trim() : '';
    if (!user || !to) {
      await finish(base, { status: 'skipped', reason: user ? 'no_email' : 'no_customer' });
      return 'skipped';
    }
    const { subject, html, text } = buildPickupEmail(kind, ctx);
    let result;
    try { result = await send({ to, subject, html, text }); } catch (err) { result = { success: false, error: err?.message || String(err) }; }
    if (result && result.success) {
      await finish(base, { status: 'sent', notifiedAt: new Date(), error: null });
      return 'sent';
    }
    await finish(base, { status: 'failed', error: String(result?.error || 'send failed').slice(0, 500) });
    log(`email ${kind} for ${reservation.number} not sent`, result?.error);
    return 'failed';
  } catch (err) {
    log(`deliver ${eventId} failed`, err);
    return 'error';
  }
}

/**
 * Hook called by events.appendEvent. Synchronous, never throws, returns nothing
 * the caller has to await. With a session, waits for the session to end
 * (withTransaction commits/aborts before the caller's endSession()).
 */
function schedule(event, session) {
  try {
    if (!kindFor(event) || !event?._id) return;
    if (!currentSender()) return;
    const eventId = event._id;
    if (session && !session.hasEnded && typeof session.once === 'function') {
      // Register as pending immediately so flush() also covers not-yet-ended sessions.
      // If once() throws, the gate rejects and nothing is sent (never hangs flush()).
      const gate = new Promise((resolve) => { session.once('ended', () => resolve()); });
      track(gate.then(() => deliver(eventId))).catch((err) => log('after-commit hook failed', err));
      return;
    }
    // No session: the write is already durable; defer off the caller's path.
    track(new Promise((resolve) => setImmediate(resolve)).then(() => deliver(eventId))).catch((err) => log('deferred send failed', err));
  } catch (err) {
    log('schedule failed', err);
  }
}

module.exports = { schedule, deliver, flush, setSender, kindFor, EVENT_EMAIL, PickupNotification, MAX_ATTEMPTS };
