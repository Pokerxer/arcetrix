'use strict';
// POS pickup operations (contract §3.3 + §3.4). The branch is ALWAYS the
// cashier's open POS session shop; every query filters { tenant, shopId }.
// Platform roles are refused (separation of duties). Staff need an explicit
// location:pos_sell / location:pos_manage grant on that shop, unless they are
// tenant_owner / tenant_admin — fail closed even for tenants not opted in.
// There is no mark-paid action: `paid` comes only from settlement.settle().
const mongoose = require('mongoose');
const POSSession = require('../../models/POSSession');
const User = require('../../models/User');
const Order = require('../../models/Order');
const AuditLog = require('../../models/AuditLog');
const PickupBranch = require('../../models/PickupBranch');
const PickupReservation = require('../../models/PickupReservation');
const PickupPaymentAttempt = require('../../models/PickupPaymentAttempt');
const PickupSuspense = require('../../models/PickupSuspense');
const PickupLookupThrottle = require('../../models/PickupLookupThrottle');
const { PickupError } = require('./errors');
const { getConfig } = require('./config');
const R = require('./reservations');
const codes = require('./codes');
const { placeHolds, releaseHolds } = require('./holds');
const { appendEvent, actorFrom } = require('./events');
const { getProvider } = require('./paymentProvider');
const settlement = require('./settlement');
const { hit } = require('./throttle');

const OID = /^[a-f\d]{24}$/i;
const OPEN_ACTIONS = ['location:pos_sell', 'location:pos_manage'];
const PLATFORM_ROLES = ['super_admin', 'admin'];
const MANAGER_ROLES = ['tenant_owner', 'tenant_admin'];
const DECLINE_REASONS = ['out_of_stock', 'damaged_stock', 'price_differs', 'shop_closing', 'other'];
const TABS = {
  needs_confirmation: ['reserved_unconfirmed'],
  ready: ['confirmed_held'],
  awaiting_payment: ['awaiting_payment'],
  paid: ['paid', 'paid_uncollected', 'handed_over'],
  history: ['collected', 'declined', 'cancelled', 'expired_unpaid', 'refund_pending', 'refunded'],
};
const NOT_RECOGNISED = 'Code not recognised at this shop. Ask the customer to check the pickup address in their confirmation.';
const WINDOW_MS = 15 * 60 * 1000;
const VERIFY_EVERY_MS = 10 * 1000; // payment-status provider verify throttle (M3)
const LIMITS = { user: 10, register: 20, tenant: 200 }; // per 15 min, 15 min, 1 hour (L1)

// ── branch + access ─────────────────────────────────────────────────────────

/** Resolve the cashier's pickup branch; sets req.pickupShopId / req.pickupShop. */
async function resolveBranch(req) {
  if (!req.posUser || PLATFORM_ROLES.includes(req.user?.role)) {
    throw new PickupError(403, 'FORBIDDEN', 'Pickup orders are handled from a shop POS login.');
  }
  const session = await POSSession.findOne({
    tenant: req.tenant._id, status: 'open',
    $or: [{ activeCashier: req.user._id }, { activeCashier: null, openedBy: req.user._id }],
  }).sort({ openedAt: -1 }).lean();
  if (!session) throw new PickupError(409, 'NO_OPEN_SESSION', 'Open your shop session first.');
  const shopId = session.shopId ? String(session.shopId).toLowerCase() : null;
  const asked = req.query?.shopId ?? req.body?.shopId;
  if (asked !== undefined && asked !== null && asked !== '' && String(asked).toLowerCase() !== shopId) {
    throw new PickupError(403, 'SHOP_MISMATCH', 'This POS session belongs to a different shop.');
  }
  const shop = OID.test(shopId || '') ? (req.tenant.posSettings?.shops || []).find((s) => String(s._id) === shopId) : null;
  if (!shop) throw new PickupError(409, 'NOT_A_PICKUP_BRANCH', 'This register is not a pickup branch.');
  if (!MANAGER_ROLES.includes(req.user.role)) {
    const { loadWarehouseGrants } = require('../warehouseAccess');
    const { buildPOSLocationAccess } = require('../posShopScope.service');
    const user = await User.findById(req.user._id).select('_id tenant role customRole +customRoleAssignmentId').lean();
    let grants = {};
    try { grants = user ? await loadWarehouseGrants(user, OPEN_ACTIONS) : {}; } catch (err) { if (err.statusCode !== 403) throw err; }
    const registers = (req.tenant.posSettings?.shops || []).filter((s) => s.active !== false && s.warehouse)
      .map((s) => ({ shopId: String(s._id), warehouse: String(s.warehouse) }));
    const held = buildPOSLocationAccess(registers, grants).shops.get(shopId);
    if (!held || !OPEN_ACTIONS.some((a) => held.has(a))) throw new PickupError(403, 'FORBIDDEN', 'You are not assigned to this shop.');
  }
  req.pickupShopId = shopId;
  req.pickupShop = shop;
  req.pickupSession = session;
  return shopId;
}

const OPEN_SUSPENSE = ['open', 'refund_required', 'refund_pending'];
const scope = (req) => ({ tenant: req.tenant._id, shopId: req.pickupShopId });

async function findOwn(req, id) {
  if (!OID.test(String(id))) throw new PickupError(404, 'NOT_FOUND', 'Order not found');
  let r = await PickupReservation.findOne({ _id: id, ...scope(req) }).lean();
  if (!r) throw new PickupError(404, 'NOT_FOUND', 'Order not found');
  if (await require('./expiry').expireDue({ _id: r._id })) r = await PickupReservation.findById(r._id).lean();
  return r;
}

// ── reads ───────────────────────────────────────────────────────────────────

async function listOrders(req) {
  const tab = req.query.tab || 'needs_confirmation';
  if (!TABS[tab]) throw new PickupError(400, 'VALIDATION_ERROR', `tab must be one of ${Object.keys(TABS).join(', ')}`);
  await require('./expiry').expireDue(scope(req));
  const counts = {};
  const agg = await PickupReservation.aggregate([
    { $match: { tenant: req.tenant._id, shopId: req.pickupShopId } },
    { $group: { _id: '$state', n: { $sum: 1 } } },
  ]);
  for (const [name, states] of Object.entries(TABS)) counts[name] = agg.filter((a) => states.includes(a._id)).reduce((s, a) => s + a.n, 0);
  const sort = tab === 'history' ? { updatedAt: -1 } : { createdAt: 1 };
  const rows = await PickupReservation.find({ ...scope(req), state: { $in: TABS[tab] } }).sort(sort).limit(tab === 'history' ? 50 : 200).lean();
  return {
    counts,
    orders: rows.map((r) => ({
      id: String(r._id), number: r.number, firstName: r.customerFirstName || '',
      pickupWindow: { start: r.pickupWindow?.start || null, end: r.pickupWindow?.end || null },
      itemCount: r.items.reduce((a, l) => a + l.quantity, 0), totalMinor: r.totalMinor, state: r.state,
      note: r.pendingRevision ? 'Waiting for the customer to accept changes' : (r.declineReason || r.cancelReason || null),
    })),
  };
}

async function getOrder(req, id) { return R.posView(await findOwn(req, id)); }

// ── price check (charge-time checklist, prices pinned — never raised) ───────

async function priceCheck(r, items = r.items) {
  const parsed = items.map((l, index) => ({
    index, subProductId: String(l.subProduct), sizeId: String(l.size), packQty: l.packQty || 1, quantity: l.quantity,
    key: `${l.subProduct}:${l.size}:${l.packQty || 1}`,
  }));
  const pinned = new Map(items.map((l) => [`${l.subProduct}:${l.size}:${l.packQty || 1}`, l.unitPriceMinor]));
  const quote = await R.quoteAtBranch(r.tenant, r.shopId, parsed, { ignoreGates: true, pinned, skipStock: r.holdState === 'held' });
  const reasons = new Set();
  for (const l of quote.lines) for (const x of l.result.reasons) reasons.add(x);
  for (const x of quote.basket?.reasons || []) reasons.add(x);
  return { ok: quote.eligible, reasons: [...reasons], quote };
}

// ── confirm / decline ───────────────────────────────────────────────────────

async function txn(fn) {
  const session = await mongoose.startSession();
  try { let out; await session.withTransaction(async () => { out = await fn(session); }); return out; }
  finally { await session.endSession(); }
}

async function confirm(req, id) {
  const r = await findOwn(req, id);
  if (r.state !== 'reserved_unconfirmed') throw new PickupError(409, 'INVALID_STATE', 'Only orders that need confirmation can be confirmed.');
  const check = await priceCheck({ ...r, holdState: 'held' }); // stock is checked by the hold itself
  if (!check.ok) throw new PickupError(422, 'PRICE_CHECK_FAILED', 'This order no longer passes the pickup price check. Decline it with a reason.', { reasons: check.reasons });
  const [config, branch] = await Promise.all([getConfig(), PickupBranch.findOne(scope(req)).lean()]);
  const now = new Date();
  const end = new Date(now.getTime() + (branch?.windowMinutes || 120) * 60000);
  const updated = await txn(async (session) => {
    const u = await PickupReservation.findOneAndUpdate(
      { _id: r._id, ...scope(req), state: 'reserved_unconfirmed' },
      { $set: { state: 'confirmed_held', confirmedAt: now, holdState: 'held', pickupWindow: { start: now, end },
        holdExpiresAt: new Date(end.getTime() + config.graceMinutes * 60000) } },
      { returnDocument: 'after', session },
    ).lean();
    if (!u) throw new PickupError(409, 'INVALID_STATE', 'This order changed. Refresh and try again.');
    await placeHolds(u, session);
    await appendEvent(u, { action: 'confirm', from: 'reserved_unconfirmed', to: 'confirmed_held', actor: actorFrom(req, 'pos_user'), req }, session);
    return u;
  });
  return R.posView(updated);
}

function textReason(value, field, { required = true } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new PickupError(400, 'REASON_REQUIRED', `${field} is required`);
    return null;
  }
  if (typeof value !== 'string' || !value.trim() || value.length > 500) throw new PickupError(400, 'REASON_REQUIRED', `${field} must be 1–500 characters`);
  return value.trim();
}

async function decline(req, id) {
  const reason = req.body?.reason;
  if (!DECLINE_REASONS.includes(reason)) throw new PickupError(400, 'REASON_REQUIRED', `reason must be one of ${DECLINE_REASONS.join(', ')}`);
  const note = textReason(req.body?.note, 'note', { required: reason === 'other' });
  const r = await findOwn(req, id);
  if (!['reserved_unconfirmed', 'confirmed_held'].includes(r.state)) throw new PickupError(409, 'INVALID_STATE', 'Only unpaid orders that are not awaiting payment can be declined.');
  const updated = await txn(async (session) => {
    const u = await PickupReservation.findOneAndUpdate(
      { _id: r._id, ...scope(req), state: r.state, activeAttempt: null },
      { $set: { state: 'declined', declinedAt: new Date(), declineReason: reason, declineNote: note, holdState: r.holdState === 'held' ? 'released' : r.holdState, pendingRevision: null } },
      { returnDocument: 'after', session },
    ).lean();
    if (!u) throw new PickupError(409, 'INVALID_STATE', 'This order changed. Refresh and try again.');
    if (r.holdState === 'held') await releaseHolds(r, r.items, session);
    await appendEvent(u, { action: 'decline', from: r.state, to: 'declined', actor: actorFrom(req, 'pos_user'), reason: note ? `${reason}: ${note}` : reason, req }, session);
    return u;
  });
  return R.posView(updated);
}

// ── lookup (read-only; attempts throttled in a shared store) ────────────────
// L1: backup codes (guessable) are counted with ONE atomic $inc-with-window-
// reset BEFORE the lookup runs, and the returned count is checked first, so
// parallel guesses cannot overshoot the limit. A recognised code gives its
// hit back. QR tokens (128-bit) only count when they fail.

const WINDOWS = { user: WINDOW_MS, register: WINDOW_MS, tenant: 60 * 60 * 1000 };
const throttleIds = (req) => ({
  user: `user:${req.user._id}`, register: `register:${req.tenant._id}:${req.pickupShopId}`, tenant: `tenant:${req.tenant._id}`,
});

async function countAttempt(req, now) {
  const ids = throttleIds(req);
  const [u, g, t] = await Promise.all(['user', 'register', 'tenant'].map((k) => hit(ids[k], WINDOWS[k], now)));
  return { user: u.count, register: g.count, tenant: t.count };
}

const overLimit = (c) => c.user > LIMITS.user || c.register > LIMITS.register || c.tenant > LIMITS.tenant;

async function lockRegister(req, counts, now) {
  const registerKey = throttleIds(req).register;
  const locked = await PickupLookupThrottle.findOneAndUpdate(
    { _id: registerKey, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
    { $set: { lockedUntil: new Date(+now + WINDOW_MS), expiresAt: new Date(+now + 2 * WINDOW_MS) } },
  );
  if (locked) {
    await AuditLog.create({
      actorUserId: req.user._id, actorRole: req.user.role, action: 'PICKUP_LOOKUP_LOCKOUT', actionCategory: 'auth',
      targetTenantId: req.tenant._id, ipAddress: req.ip,
      changes: { before: null, after: { scope: { shopId: req.pickupShopId, variantKey: null }, value: { failures: counts } } },
      result: 'denied',
    }).catch(() => {});
  }
}

async function giveBack(req) {
  const ids = throttleIds(req);
  await Promise.all(Object.values(ids).map((id) => PickupLookupThrottle.updateOne({ _id: id, count: { $gt: 0 } }, { $inc: { count: -1 } })));
}

const LOCKED = () => new PickupError(423, 'LOOKUP_LOCKED', 'Too many unrecognised codes. Scan the customer\'s QR code instead, or try typing again in 15 minutes.');

async function lookup(req) {
  const parsed = codes.parseLookup(req.body?.code);
  if (parsed.kind === 'payment') throw new PickupError(400, 'PAYMENT_QR_SCANNED', 'This is a payment QR, not a pickup code.');
  const now = new Date();
  if (parsed.kind === 'backup') {
    const lock = await PickupLookupThrottle.findById(throttleIds(req).register).lean();
    if (lock?.lockedUntil && new Date(lock.lockedUntil) > now) throw LOCKED();
    const counts = await countAttempt(req, now); // counted BEFORE the lookup runs
    if (overLimit(counts)) { await lockRegister(req, counts, now); throw LOCKED(); }
  }
  let r = null;
  if (parsed.kind === 'qr') r = await PickupReservation.findOne({ ...scope(req), codeHash: parsed.codeHash }).lean();
  if (parsed.kind === 'backup') r = await PickupReservation.findOne({ ...scope(req), backupHash: codes.backupHashOf(req.pickupShopId, parsed.code) }).lean();
  if (!r) {
    if (parsed.kind !== 'backup') {
      const counts = await countAttempt(req, now);
      if (overLimit(counts)) await lockRegister(req, counts, now);
    }
    throw new PickupError(404, 'PICKUP_CODE_NOT_RECOGNISED', NOT_RECOGNISED);
  }
  if (parsed.kind === 'backup') await giveBack(req); // only failures count
  if (await require('./expiry').expireDue({ _id: r._id })) r = await PickupReservation.findById(r._id).lean();
  await appendEvent(r, { action: 'scan', actor: actorFrom(req, 'pos_user'), req });
  return { reservation: await R.posView(r) };
}

// ── live attempt handling ───────────────────────────────────────────────────

/** Resolve any live attempt before changing money terms. Returns 'clear' or throws. */
async function clearLiveAttempt(r, { allowReuse = false } = {}) {
  const live = await PickupPaymentAttempt.findOne({ reservation: r._id, state: { $in: R.LIVE_ATTEMPT } }).lean();
  if (!live) return { live: null };
  if (allowReuse && live.state === 'pending' && new Date(live.expiresAt) > new Date() && live.revision === r.revision) return { reuse: live };
  const out = await settlement.settle(live.provider, live.reference);
  if (out.outcome === 'settled' || out.outcome === 'already_settled') throw new PickupError(409, 'INVALID_STATE', 'This order has just been paid.');
  if (out.outcome === 'failed') return { live: null };
  if (out.outcome === 'suspense') throw new PickupError(409, 'PAYMENT_UNDER_REVIEW', 'A payment for this order is under review.');
  await settlement.markUncertain(live);
  throw new PickupError(409, 'PREVIOUS_ATTEMPT_UNCERTAIN', 'Checking the previous payment. Try again shortly.');
}

// ── revisions (reduce only; the customer must accept) ──────────────────────

async function proposeRevision(req, id) {
  const r = await findOwn(req, id);
  if (!['confirmed_held', 'awaiting_payment'].includes(r.state)) throw new PickupError(409, 'INVALID_STATE', 'Only confirmed, unpaid orders can be changed.');
  if (r.pendingRevision) throw new PickupError(409, 'REVISION_PENDING', 'A change is already waiting for the customer.');
  const lines = req.body?.lines;
  const fail = (reasons) => { throw new PickupError(422, 'REVISION_CHECK_FAILED', 'This change cannot be made.', { reasons }); };
  if (!Array.isArray(lines) || lines.length !== r.items.length) fail(['lines_mismatch']);
  const qty = new Map();
  for (const l of lines) {
    const cur = r.items.find((x) => x.lineId === l?.lineId);
    if (!cur || qty.has(l.lineId) || !Number.isSafeInteger(l.quantity) || l.quantity < 0) fail(['lines_mismatch']);
    if (l.quantity > cur.quantity) fail(['quantity_increase']);
    qty.set(l.lineId, l.quantity);
  }
  const kept = r.items.filter((x) => qty.get(x.lineId) > 0).map((x) => ({ ...x, quantity: qty.get(x.lineId) }));
  if (!kept.length) fail(['empty_basket']);
  if (kept.length === r.items.length && kept.every((x) => x.quantity === r.items.find((y) => y.lineId === x.lineId).quantity)) fail(['no_change']);
  const check = await priceCheck({ ...r, holdState: 'held' }, kept);
  if (!check.ok) fail(check.reasons);
  await clearLiveAttempt(r);
  const items = kept.map((x, i) => {
    const p = check.quote.basket.lines[i];
    return { ...x, lineTotalMinor: p.lineTotalMinor, vendorPayoutMinor: p.vendorPayoutMinor, commissionMinor: p.commissionMinor };
  });
  const pendingRevision = {
    revision: r.revision + 1, items, totalMinor: items.reduce((a, x) => a + x.lineTotalMinor, 0),
    previousTotalMinor: r.totalMinor, createdAt: new Date(), createdBy: req.user._id,
  };
  const u = await PickupReservation.findOneAndUpdate(
    // L7: activeAttempt null — a payment link issued after clearLiveAttempt() wins the race
    { _id: r._id, ...scope(req), revision: r.revision, pendingRevision: null, activeAttempt: null, state: { $in: ['confirmed_held', 'awaiting_payment'] } },
    { $set: { pendingRevision } }, { returnDocument: 'after' },
  ).lean();
  if (!u) throw new PickupError(409, 'INVALID_STATE', 'This order changed. Refresh and try again.');
  await appendEvent(u, { action: 'revise_propose', actor: actorFrom(req, 'pos_user'), reason: 'quantity_reduced', req });
  return R.posView(u);
}

/**
 * C3-08: re-price each line at min(confirmed price, today's effective shelf).
 * Only when the failure is a shelf-price drop, the result is strictly lower
 * and the re-quote passes every rule (incl. the per-unit minimum margin).
 * Proposes a pendingRevision (customer accepts/rejects as with any change).
 * Call only after clearLiveAttempt() reported no live attempt.
 */
const PRICE_DROP_REASONS = ['above_shelf', 'promotion_mismatch', 'margin_below_min'];
async function offerLowerPrice(req, r, check) {
  if (!check.reasons.length || !check.reasons.every((x) => PRICE_DROP_REASONS.includes(x))) return null;
  if (!check.reasons.some((x) => x === 'above_shelf' || x === 'promotion_mismatch')) return null;
  const qlines = check.quote?.lines || [];
  if (qlines.length !== r.items.length) return null;
  const lowered = r.items.map((l, i) => {
    const sh = qlines[i]?.result?.shelf;
    if (!sh || !Number.isSafeInteger(sh.baseMinor)) return null;
    const effective = Number.isSafeInteger(sh.promoMinor) && sh.promoMinor > 0 && sh.promoMinor < sh.baseMinor ? sh.promoMinor : sh.baseMinor;
    return { ...l, unitPriceMinor: Math.min(l.unitPriceMinor, effective) };
  });
  if (lowered.some((l) => !l)) return null;
  const again = await priceCheck({ ...r, holdState: 'held' }, lowered);
  if (!again.ok) return null; // e.g. the lower price breaks the minimum margin → keep refusing
  const items = lowered.map((x, i) => {
    const p = again.quote.basket.lines[i];
    return { ...x, lineTotalMinor: p.lineTotalMinor, vendorPayoutMinor: p.vendorPayoutMinor, commissionMinor: p.commissionMinor };
  });
  const totalMinor = items.reduce((a, x) => a + x.lineTotalMinor, 0);
  if (!(totalMinor < r.totalMinor)) return null;
  const pendingRevision = {
    revision: r.revision + 1, items, totalMinor, previousTotalMinor: r.totalMinor,
    createdAt: new Date(), createdBy: req.user._id, reason: 'price_lowered',
  };
  const u = await PickupReservation.findOneAndUpdate(
    { _id: r._id, ...scope(req), revision: r.revision, pendingRevision: null, activeAttempt: r.activeAttempt ?? null, state: { $in: ['confirmed_held', 'awaiting_payment'] } },
    { $set: { pendingRevision, activeAttempt: null } }, { returnDocument: 'after' }, // any attached attempt is dead (clearLiveAttempt)
  ).lean();
  if (!u) return null;
  await appendEvent(u, { action: 'revise_propose', actor: actorFrom(req, 'pos_user'), reason: 'price_lowered', req });
  return u;
}

// ── payment link / status ───────────────────────────────────────────────────

const attemptView = (a) => (a ? {
  id: String(a._id), reference: a.reference, checkoutUrl: a.checkoutUrl, amountMinor: a.amountMinor,
  currency: a.currency, expiresAt: a.expiresAt, state: a.state,
} : null);

async function paymentLink(req, id) {
  const channel = req.body?.channel ?? 'qr';
  if (!['qr', 'sms', 'whatsapp'].includes(channel)) throw new PickupError(400, 'VALIDATION_ERROR', 'channel must be qr, sms or whatsapp');
  let r = await findOwn(req, id);
  if (!['confirmed_held', 'awaiting_payment'].includes(r.state)) throw new PickupError(409, 'INVALID_STATE', 'Payment can be taken only for a confirmed, unpaid order.');
  if (r.pendingRevision) throw new PickupError(409, 'REVISION_PENDING', 'Wait for the customer to accept or reject the change.');
  const provider = getProvider();
  if (r.activeAttempt) {
    const active = await PickupPaymentAttempt.findById(r.activeAttempt).lean();
    if (active?.state === 'mismatch') throw new PickupError(409, 'PAYMENT_UNDER_REVIEW', 'A payment for this order is under review.');
  }
  // A late / mismatched / unfulfillable payment still under review: the customer
  // has already paid once, so never issue a second link until finance resolves it (QA X14 finding 1).
  if (await PickupSuspense.exists({ reservation: r._id, state: { $in: OPEN_SUSPENSE } })) {
    throw new PickupError(409, 'PAYMENT_UNDER_REVIEW', 'A payment for this order is under review.');
  }
  const { reuse } = await clearLiveAttempt(r, { allowReuse: true });
  if (reuse) return { attempt: attemptView(reuse) };
  r = await findOwn(req, id);
  const check = await priceCheck(r);
  if (!check.ok) {
    // C3-08: the shelf price dropped below the confirmed price → offer the
    // customer the LOWER total (never higher) as a revision they must accept.
    const offered = await offerLowerPrice(req, r, check);
    if (offered) {
      throw new PickupError(409, 'REVISION_PENDING', 'The shelf price is now lower. The customer must accept the lower total before paying.',
        { priceLowered: true, previousTotalMinor: r.totalMinor, totalMinor: offered.pendingRevision.totalMinor });
    }
    throw new PickupError(422, 'PRICE_CHECK_FAILED', 'The price check failed. Do not take payment; offer free cancellation.', { reasons: check.reasons });
  }
  const config = await getConfig();
  const now = new Date();
  const crypto = require('node:crypto');
  let attempt;
  try {
    attempt = (await PickupPaymentAttempt.create({
      reservation: r._id, tenant: r.tenant, shopId: r.shopId, revision: r.revision, provider: provider.name,
      reference: `dhp-${crypto.randomBytes(12).toString('base64url')}`, amountMinor: r.totalMinor, currency: 'NGN',
      state: 'pending', channel, expiresAt: new Date(+now + config.paymentLinkTtlMinutes * 60000), createdBy: req.user._id,
    })).toObject();
  } catch (err) {
    if (err?.code === 11000) throw new PickupError(409, 'PREVIOUS_ATTEMPT_UNCERTAIN', 'Another payment link is being created. Try again shortly.');
    throw err;
  }
  let checkoutUrl;
  try {
    const customer = await User.findById(r.customer).select('email').lean();
    ({ checkoutUrl } = await provider.initialize({
      reference: attempt.reference, amountMinor: attempt.amountMinor, email: customer?.email,
      metadata: { kind: 'pickup_reservation', reservationId: String(r._id), revision: r.revision, attempt: String(attempt._id), tenantId: String(r.tenant), paymentAccount: 'platform' },
    }));
  } catch {
    await PickupPaymentAttempt.updateOne({ _id: attempt._id }, { $set: { state: 'failed', providerStatus: 'initialize_failed' }, $unset: { live: 1 } });
    throw new PickupError(502, 'PAYMENT_PROVIDER_ERROR', 'Could not create the payment link. Try again.');
  }
  attempt = await PickupPaymentAttempt.findByIdAndUpdate(attempt._id, { $set: { checkoutUrl } }, { returnDocument: 'after' }).lean();
  const holdUntil = new Date(+attempt.expiresAt + 10 * 60000);
  const u = await PickupReservation.findOneAndUpdate(
    { _id: r._id, ...scope(req), revision: r.revision, pendingRevision: null, state: { $in: ['confirmed_held', 'awaiting_payment'] } },
    [{ $set: { state: 'awaiting_payment', awaitingPaymentAt: now, activeAttempt: attempt._id,
      holdExpiresAt: { $max: ['$holdExpiresAt', holdUntil] } } }],
    { returnDocument: 'after', updatePipeline: true },
  ).lean();
  if (!u) {
    await PickupPaymentAttempt.updateOne({ _id: attempt._id, state: 'pending' }, { $set: { state: 'superseded' }, $unset: { live: 1 } });
    throw new PickupError(409, 'INVALID_STATE', 'This order changed. Refresh and try again.');
  }
  await appendEvent(u, { action: 'link_issue', from: r.state, to: 'awaiting_payment', actor: actorFrom(req, 'pos_user'), paymentAttempt: attempt._id, paymentReference: attempt.reference, req });
  return { attempt: attemptView(attempt) };
}

async function paymentStatus(req, id) {
  let r = await findOwn(req, id);
  let attempt = r.activeAttempt ? await PickupPaymentAttempt.findById(r.activeAttempt).lean() : null;
  // M3: at most one provider verify per attempt per 10 s, claimed atomically.
  const now = new Date();
  const claimed = attempt && R.LIVE_ATTEMPT.includes(attempt.state) && (await PickupPaymentAttempt.updateOne(
    { _id: attempt._id, state: { $in: R.LIVE_ATTEMPT }, $or: [{ lastVerifiedAt: null }, { lastVerifiedAt: { $lte: new Date(+now - VERIFY_EVERY_MS) } }] },
    { $set: { lastVerifiedAt: now } },
  )).modifiedCount === 1;
  if (claimed) {
    try { await settlement.settle(attempt.provider, attempt.reference); } catch (err) {
      if (err.code !== 'PAYMENT_PROVIDER_NOT_CONFIGURED') throw err;
    }
    r = await findOwn(req, id);
    attempt = await PickupPaymentAttempt.findById(attempt._id).lean();
  }
  if (!attempt) attempt = await PickupPaymentAttempt.findOne({ reservation: r._id }).sort({ createdAt: -1 }).lean();
  const [sale, suspense] = await Promise.all([
    r.saleRef ? Order.findById(r.saleRef).select('orderNumber').lean() : null,
    PickupSuspense.find({ reservation: r._id }).select('kind state amountMinor currency detail createdAt').lean(),
  ]);
  return {
    state: attempt ? attempt.state : 'none',
    reservationState: r.state,
    attempt: attemptView(attempt),
    sale: sale ? { id: String(sale._id), number: sale.orderNumber } : null,
    suspense: suspense.map((s) => ({ id: String(s._id), kind: s.kind, state: s.state, amountMinor: s.amountMinor, currency: s.currency, detail: s.detail, createdAt: s.createdAt })),
  };
}

// ── handover / collect / cancel ─────────────────────────────────────────────

async function handover(req, id) {
  const r = await findOwn(req, id);
  if (r.state === 'handed_over') return R.posView(r);
  const u = await PickupReservation.findOneAndUpdate(
    { _id: r._id, ...scope(req), state: { $in: ['paid', 'paid_uncollected'] }, saleRef: { $ne: null } },
    { $set: { state: 'handed_over', handedOverAt: new Date() } }, { returnDocument: 'after' },
  ).lean();
  if (!u) throw new PickupError(409, 'INVALID_STATE', 'Hand over is available only after the payment is verified.');
  await appendEvent(u, { action: 'handover', from: r.state, to: 'handed_over', actor: actorFrom(req, 'pos_user'), req });
  return R.posView(u);
}

async function collect(req, id) {
  const r = await findOwn(req, id);
  if (r.state === 'collected') return R.posView(r);
  const u = await PickupReservation.findOneAndUpdate(
    { _id: r._id, ...scope(req), state: 'handed_over' },
    { $set: { state: 'collected', collectedAt: new Date() } }, { returnDocument: 'after' },
  ).lean();
  if (!u) throw new PickupError(409, 'INVALID_STATE', 'Mark collected after handing the order over.');
  if (u.saleRef) await Order.updateOne({ _id: u.saleRef, tenant: u.tenant }, { $set: { status: 'delivered', deliveredAt: u.collectedAt } });
  await appendEvent(u, { action: 'collected', from: 'handed_over', to: 'collected', actor: actorFrom(req, 'pos_user'), req });
  return R.posView(u);
}

async function cancel(req, id) {
  const reason = textReason(req.body?.reason, 'reason');
  await findOwn(req, id);
  const u = await R.cancelReservation({ _id: id, ...scope(req) }, { req, actorKind: 'pos_user', reason });
  return R.posView(u);
}

module.exports = {
  resolveBranch, listOrders, getOrder, confirm, decline, lookup, proposeRevision,
  paymentLink, paymentStatus, handover, collect, cancel, priceCheck, TABS, DECLINE_REASONS,
};
