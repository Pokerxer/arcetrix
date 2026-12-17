'use strict';
// Pickup expiry sweep (05 §3.6). Callable as a function (job/cron) and from
// server/scripts/pickup-expire.js. Every transition is conditional so it is
// safe to run concurrently with POS actions and settlement.
//  1. payment attempts past TTL + margin → provider verify first: paid →
//     settle; abandoned / pending / failed → expired; money in flight
//     (ongoing/processing/queued) or provider unreachable → uncertain.
//     Never 'failed' and never expired blind (H1). Within TTL + margin nothing
//     changes, so a new link keeps being refused (PREVIOUS_ATTEMPT_UNCERTAIN).
//  2. reserved_unconfirmed past confirmDeadline → expired_unpaid (no stock held)
//  3. confirmed_held / awaiting_payment with NO live attempt past holdExpiresAt
//     → expired_unpaid, hold released
//  4. paid past pickup window + grace → paid_uncollected (never treated as a no-show)
//  Steps 2–3 skip any reservation with a verified payment or an unresolved
//  suspense row (M2). 5. codes wiped 24 h after a terminal state (L2).
//  Each run stamps PickupConfig.expiryLastRunAt (shown in GET /config).
const mongoose = require('mongoose');
const PickupReservation = require('../../models/PickupReservation');
const PickupPaymentAttempt = require('../../models/PickupPaymentAttempt');
const PickupConfig = require('../../models/PickupConfig');
const { getConfig } = require('./config');
const { releaseHolds } = require('./holds');
const { appendEvent } = require('./events');
const settlement = require('./settlement');

const ATTEMPT_MARGIN_MS = 15 * 60000; // after the link TTL, before expiry may close an attempt
const IN_FLIGHT = ['ongoing', 'processing', 'queued'];
const TERMINAL = ['collected', 'declined', 'cancelled', 'expired_unpaid', 'refunded'];
const CODE_TTL_AFTER_TERMINAL_MS = 24 * 3600000;

async function expireAttempts(now, reservationIds = null) {
  const q = { state: { $in: ['pending', 'uncertain'] }, expiresAt: { $lt: new Date(+now - ATTEMPT_MARGIN_MS) } };
  if (reservationIds) q.reservation = { $in: reservationIds };
  const stale = await PickupPaymentAttempt.find(q).limit(200).lean();
  let expired = 0; let settled = 0; let uncertain = 0;
  for (const a of stale) {
    let out;
    try { out = await settlement.settle(a.provider, a.reference, { failedState: 'expired' }); } catch { out = { outcome: 'uncertain' }; }
    if (out.outcome === 'settled' || out.outcome === 'already_settled') { settled += 1; continue; }
    if (out.outcome === 'failed') { expired += 1; continue; } // closed as 'expired' by settle
    if (out.outcome === 'pending' && !IN_FLIGHT.includes(out.gatewayStatus)) {
      if (await settlement.closeAttempt(a, 'expired', out.gatewayStatus || 'expired')) expired += 1;
      continue;
    }
    if (out.outcome === 'pending' || out.outcome === 'uncertain') { await settlement.markUncertain(a); uncertain += 1; }
  }
  return { expired, settled, uncertain };
}

/** L2: a pickup code stops working 24 h after the reservation reaches a terminal state. */
async function wipeOldCodes(now) {
  const r = await PickupReservation.updateMany(
    { state: { $in: TERMINAL }, updatedAt: { $lt: new Date(+now - CODE_TTL_AFTER_TERMINAL_MS) },
      $or: [{ codeHash: { $type: 'string' } }, { backupHash: { $type: 'string' } }] },
    { $unset: { codeHash: 1, backupHash: 1 } },
    { timestamps: false },
  );
  return r.modifiedCount || 0;
}

async function expireReservation(r, from, now) {
  const session = await mongoose.startSession();
  try {
    let done = false;
    await session.withTransaction(async () => {
      const u = await PickupReservation.findOneAndUpdate(
        { _id: r._id, state: from, activeAttempt: r.activeAttempt ?? null },
        { $set: { state: 'expired_unpaid', expiredAt: now, holdState: r.holdState === 'held' ? 'released' : r.holdState, pendingRevision: null } },
        { returnDocument: 'after', session },
      ).lean();
      if (!u) return;
      if (r.holdState === 'held') await releaseHolds(r, r.items, session);
      await appendEvent(u, { action: 'expire', from, to: 'expired_unpaid', actor: { kind: 'system' } }, session);
      done = true;
    });
    return done;
  } finally { await session.endSession(); }
}

async function runExpiry({ now = new Date(), scope = null } = {}) {
  const config = await getConfig();
  const sc = scope || {};
  const ids = scope ? (await PickupReservation.find(sc).select('_id').limit(500).lean()).map((x) => x._id) : null;
  const attempts = await expireAttempts(now, ids);
  let expiredReservations = 0;
  const unconfirmed = await PickupReservation.find({ ...sc, state: 'reserved_unconfirmed', confirmDeadline: { $lt: now } }).limit(500).lean();
  for (const r of unconfirmed) {
    if (await settlement.hasMoneySignal(r._id)) continue;
    if (await expireReservation(r, 'reserved_unconfirmed', now)) expiredReservations += 1;
  }
  const held = await PickupReservation.find({ ...sc, state: { $in: ['confirmed_held', 'awaiting_payment'] }, holdExpiresAt: { $lt: now } }).limit(500).lean();
  for (const r of held) {
    if (await PickupPaymentAttempt.exists({ reservation: r._id, state: { $in: ['pending', 'uncertain'] } })) continue;
    if (await settlement.hasMoneySignal(r._id)) continue; // paid (or under review) — never expired_unpaid (M2)
    if (r.state === 'awaiting_payment' && r.activeAttempt) {
      // the active attempt is dead (failed/expired/superseded) — detach it first
      await PickupReservation.updateOne({ _id: r._id, state: 'awaiting_payment', activeAttempt: r.activeAttempt }, { $set: { activeAttempt: null } });
      r.activeAttempt = null;
    }
    if (await expireReservation(r, r.state, now)) expiredReservations += 1;
  }
  const graceMs = config.graceMinutes * 60000;
  const paid = await PickupReservation.find({ ...sc, state: 'paid', 'pickupWindow.end': { $lt: new Date(+now - graceMs) } }).limit(500).lean();
  let uncollected = 0;
  for (const r of paid) {
    const u = await PickupReservation.findOneAndUpdate({ _id: r._id, state: 'paid' }, { $set: { state: 'paid_uncollected' } }, { returnDocument: 'after' }).lean();
    if (u) { uncollected += 1; await appendEvent(u, { action: 'expire', from: 'paid', to: 'paid_uncollected', actor: { kind: 'system' } }); }
  }
  if (scope) return { attempts, expiredReservations, paidUncollected: uncollected, codesWiped: 0 };
  const codesWiped = await wipeOldCodes(now);
  await PickupConfig.updateOne({ _id: 'global' }, { $set: { expiryLastRunAt: now } }, { upsert: true, setDefaultsOnInsert: true, timestamps: false }); // not a config edit
  return { attempts, expiredReservations, paidUncollected: uncollected, codesWiped };
}

/**
 * Lazy expiry (prod runs on Vercel serverless, where no in-process cron fires):
 * before a reservation, a customer's list or a branch's list is read or acted
 * on, apply the same rules to the overdue rows in that scope. One cheap query
 * when nothing is due; never throws (a failure only means the sweep catches it).
 */
async function expireDue(scope, { now = new Date() } = {}) {
  try {
    const graceMs = (await getConfig()).graceMinutes * 60000;
    const attemptCutoff = new Date(+now - ATTEMPT_MARGIN_MS);
    const due = await PickupReservation.exists({ ...scope, $or: [
      { state: 'reserved_unconfirmed', confirmDeadline: { $lt: now } },
      { state: { $in: ['confirmed_held', 'awaiting_payment'] }, holdExpiresAt: { $lt: now } },
      { state: 'paid', 'pickupWindow.end': { $lt: new Date(+now - graceMs) } },
    ] });
    let staleAttempt = false;
    if (!due && scope._id) staleAttempt = !!(await PickupPaymentAttempt.exists({ reservation: scope._id, state: { $in: ['pending', 'uncertain'] }, expiresAt: { $lt: attemptCutoff } }));
    if (!due && !staleAttempt) return false;
    await runExpiry({ now, scope });
    return true;
  } catch (e) {
    console.warn('[pickup] lazy expiry skipped:', e?.message || e);
    return false;
  }
}

module.exports = { runExpiry, expireDue, ATTEMPT_MARGIN_MS };
