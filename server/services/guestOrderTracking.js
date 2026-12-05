'use strict';
// services/guestOrderTracking.js
//
// Guest order-status lookup (audit item 12 of the CX/conversion audit —
// docs/memory/cx-conversion-audit-fixes.md). An unauthenticated caller must
// present BOTH the order number AND the email or phone used at checkout;
// every failure — unknown reference, mismatched contact, order with no
// contact on file — returns the same constant message so neither field can
// be probed alone and no order can be enumerated.
//
// Security posture (self-reviewed):
//  - Bare Mongo document ids are refused before any query runs.
//  - The projection is a strict hand-built allowlist: status, payment status,
//    placed date, delivery method/ETA, destination city + state and the items
//    a guest already knows they bought (name, size, qty, price paid). No
//    cost/vendor internals (costPrice, vendorPriceAtPurchase, revenue shares),
//    no tenant or product ids, no name/address/phone/email, no payment
//    references, and no totals an enumerator could monetise.
//  - The AuditLog record never stores the submitted contact.
const Order = require('../models/Order');

const FAILURE_MESSAGE =
  "We couldn't find an order with those details. Check the order number and the email or phone you used at checkout.";

// ── Contact normalisation ────────────────────────────────────────────────────
// Checkout stores the buyer's email/phone on shippingAddress exactly as typed.
// Match leniently on the two shapes Nigerian customers actually alternate
// between (0803… local vs +234 803… international) and case-insensitive email.

function digitsOnly(value) {
  return typeof value === 'string' ? value.replace(/\D/g, '') : '';
}

function normalizePhone(value) {
  let digits = digitsOnly(value);
  if (digits.startsWith('234') && digits.length >= 12) digits = `0${digits.slice(3)}`;
  return digits;
}

/** Classify the submitted contact. Returns null for empty/oversized/unusable input. */
function contactChannel(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > 120) return null;
  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { type: 'email', value: email } : null;
  }
  return { type: 'phone', value: normalizePhone(trimmed) };
}

function contactMatches(order, contact) {
  const stored = order?.shippingAddress || {};
  if (contact.type === 'email') {
    return typeof stored.email === 'string' && stored.email.trim().toLowerCase() === contact.value;
  }
  if (typeof stored.phone !== 'string') return false;
  const normalized = normalizePhone(stored.phone);
  return Boolean(normalized) && (normalized === contact.value || digitsOnly(stored.phone) === contact.value);
}

// ── Projection ───────────────────────────────────────────────────────────────

function shortDate(value) {
  return new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fulfillmentNote(order) {
  switch (order.status) {
    case 'delivered':
      return `Marked delivered${order.deliveredAt ? ` on ${shortDate(order.deliveredAt)}` : ''}.`;
    case 'shipped':
      return `Left the seller${order.shippedAt ? ` on ${shortDate(order.shippedAt)}` : ''} and is on the way.`;
    case 'partially_shipped':
      return 'Some items have shipped; the rest are still being prepared.';
    case 'cancelled':
      return 'This order was cancelled. Contact support if you were charged.';
    case 'refunded':
      return 'This order was refunded.';
    default:
      return undefined;
  }
}

function project(order) {
  const info = order.shippingInfo || {};
  const delivery = { method: order.shippingMethod || undefined };
  if (info.daysMin != null) delivery.etaDaysMin = info.daysMin;
  if (info.daysMax != null) delivery.etaDaysMax = info.daysMax;
  if (info.zoneLabel) delivery.zoneLabel = info.zoneLabel;

  const view = {
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    placedAt: order.placedAt,
    delivery,
    destination: { city: order.shippingAddress?.city, state: order.shippingAddress?.state },
    items: (order.items || []).map((item) => {
      const size = item.size && typeof item.size === 'object'
        ? (item.size.displayName || item.size.size)
        : undefined;
      return {
        name: item.product?.name || 'Item',
        ...(size ? { size } : {}),
        quantity: item.quantity,
        priceAtPurchase: item.priceAtPurchase,
        itemSubtotal: item.itemSubtotal,
      };
    }),
  };
  const note = fulfillmentNote(order);
  if (note) view.note = note;
  return view;
}

// ── Audit (never stores the contact) ─────────────────────────────────────────

async function audit({ order, ip, userAgent, result }) {
  try {
    await require('../models/AuditLog').create({
      actorRole: 'system',
      action: 'GUEST_ORDER_TRACK',
      actionCategory: 'auth',
      targetType: 'Order',
      ...(order?._id ? { targetId: order._id } : {}),
      result,
      ...(ip ? { ipAddress: String(ip).slice(0, 100) } : {}),
      ...(userAgent ? { userAgent: String(userAgent).slice(0, 200) } : {}),
      justification: 'Unauthenticated guest order lookup; contact verified against the checkout contact',
    });
  } catch {
    // Audit is best-effort: never let a log failure break (or leak) the lookup.
  }
}

// ── Lookup ───────────────────────────────────────────────────────────────────

async function trackGuestOrder({ orderReference, contact, ip, userAgent }) {
  const reference = typeof orderReference === 'string' ? orderReference.trim() : '';
  const parsedContact = contactChannel(contact);
  // A 24-hex-char string is a Mongo document id, not an order number — refuse
  // it outright so the endpoint can never be used to walk the _id space.
  if (!reference || reference.length > 40 || /^[0-9a-f]{24}$/i.test(reference) || !parsedContact) return null;

  const filter = {
    orderNumber: { $in: [reference, reference.toUpperCase()] },
    status: { $ne: 'hold' },      // saved carts are not placed orders
    isVoided: { $ne: true },      // voided POS sales are not real orders
  };
  const order = await Order.findOne(filter)
    .populate('items.product', 'name slug')
    .populate('items.size', 'displayName size')
    .lean();

  const matched = order && contactMatches(order, parsedContact);
  const result = matched ? project(order) : null;
  await audit({ order: matched ? order : null, ip, userAgent, result: matched ? 'success' : 'failure' });
  return result;
}

module.exports = { trackGuestOrder, FAILURE_MESSAGE, contactChannel, contactMatches, project };
