'use strict';
// Append one PickupReservationEvent with the next seq (CAS on reservation.eventSeq).
const PickupReservation = require('../../models/PickupReservation');
const PickupReservationEvent = require('../../models/PickupReservationEvent');

function actorFrom(req, kind) {
  if (!req) return { kind: kind || 'system' };
  return { kind, userId: req.user?._id || null, role: req.user?.role || null, register: req.pickupShopId || null };
}

async function appendEvent(reservation, { action, from = null, to = null, actor, reason = null, paymentAttempt = null, paymentReference = null, amounts, req }, session) {
  const res = await PickupReservation.findOneAndUpdate(
    { _id: reservation._id },
    { $inc: { eventSeq: 1 } },
    { returnDocument: 'after', session, projection: { eventSeq: 1 } },
  );
  const [doc] = await PickupReservationEvent.create([{
    tenant: reservation.tenant, shopId: reservation.shopId, warehouse: reservation.warehouse,
    reservation: reservation._id, seq: res.eventSeq, from, to, action, actor,
    reason, revision: reservation.revision, paymentAttempt, paymentReference,
    ...(amounts ? { amounts } : {}),
    requestId: req?.id || null, ip: req?.ip || null,
  }], session ? { session } : undefined);
  // Customer email (confirm/decline/expire/payment_verified/payment_unfulfillable).
  // Fire-and-forget after commit; never throws or blocks this write.
  try { require('./notifications').schedule(doc, session); } catch { /* notifications must never break a transition */ }
  return doc;
}

module.exports = { appendEvent, actorFrom };
