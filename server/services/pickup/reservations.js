'use strict';
// Customer-side pickup reservations (contract §3.2 + §3.4) and the shared
// quote + view helpers the POS side reuses. Prices, totals and tenant identity
// always come from the server; client-sent prices are ignored.
const mongoose = require('mongoose');
const Tenant = require('../../models/Tenant');
const PickupBranch = require('../../models/PickupBranch');
const PickupVariant = require('../../models/PickupVariant');
const PickupReservation = require('../../models/PickupReservation');
const PickupPaymentAttempt = require('../../models/PickupPaymentAttempt');
const PickupReservationEvent = require('../../models/PickupReservationEvent');
const PickupCounter = require('../../models/PickupCounter');
const { PickupError } = require('./errors');
const admin = require('./admin');
const { evaluateVariant, stockPacksFrom } = require('./eligibility');
const { priceBasket, normaliseAgreement } = require('./pricing');
const codes = require('./codes');
const { appendEvent, actorFrom } = require('./events');
const { releaseHolds } = require('./holds');

const OID = /^[a-f\d]{24}$/i;
const LIVE_ATTEMPT = ['pending', 'uncertain'];
const CODE_STATES = ['confirmed_held', 'awaiting_payment', 'paid', 'paid_uncollected'];
const CANCELLABLE = ['reserved_unconfirmed', 'confirmed_held', 'awaiting_payment'];
const TERMINAL = ['collected', 'declined', 'cancelled', 'expired_unpaid', 'refunded'];
const OPEN_UNPAID = ['reserved_unconfirmed', 'confirmed_held', 'awaiting_payment'];
const MAX_OPEN_PER_CUSTOMER = 3; // M3

// Customers never see margin/payout reasons (01 K1).
const customerReason = (code) => (code === 'insufficient_stock' ? 'insufficient_stock' : 'not_available');

function parseItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 20) {
    throw new PickupError(400, 'VALIDATION_ERROR', 'items must be a list of 1–20 lines');
  }
  const seen = new Set();
  return items.map((it, index) => {
    const packQty = it?.packQty === undefined || it?.packQty === null ? 1 : it.packQty;
    if (!it || !OID.test(String(it.subProductId)) || !OID.test(String(it.sizeId))
      || !Number.isSafeInteger(packQty) || packQty < 1 || packQty > 100
      || !Number.isSafeInteger(it.quantity) || it.quantity < 1 || it.quantity > 99) {
      throw new PickupError(400, 'VALIDATION_ERROR', `Line ${index + 1}: needs subProductId, sizeId, packQty 1–100 and quantity 1–99`);
    }
    const key = `${String(it.subProductId).toLowerCase()}:${String(it.sizeId).toLowerCase()}:${packQty}`;
    if (seen.has(key)) throw new PickupError(400, 'VALIDATION_ERROR', `Line ${index + 1} repeats an earlier line`);
    seen.add(key);
    return { index, subProductId: String(it.subProductId).toLowerCase(), sizeId: String(it.sizeId).toLowerCase(), packQty, quantity: it.quantity, key };
  });
}

/**
 * Evaluate a basket at one branch. Lines must all be this tenant's listings.
 * → { ctx, lines:[{...item, sp, size, variant, result}], basket|null, eligible }
 * opts.ignoreGates: skip vendor/branch on (existing reservations, D13)
 * opts.pinned: Map(key → unitPriceMinor) — confirmed prices, never raised
 */
async function quoteAtBranch(tenantId, shopId, parsed, opts = {}) {
  const ctx = opts.ctx || await admin.buildContext(tenantId, shopId);
  const subjects = await admin.loadSubjects(ctx.tenant._id, [...new Set(parsed.map((p) => p.subProductId))]);
  const variants = await PickupVariant.find({
    tenant: ctx.tenant._id, shopId: String(ctx.shop._id),
    $or: parsed.map((p) => ({ subProduct: p.subProductId, size: p.sizeId, packQty: p.packQty })),
  }).lean();
  const vByKey = new Map(variants.map((v) => [admin.variantKeyOf(v.subProduct, v.size, v.packQty), v]));
  const stock = await admin.stockFor(ctx, parsed.map((p) => ({ sp: p.subProductId, size: p.sizeId })));
  const lines = parsed.map((p) => {
    const sp = subjects.get(p.subProductId) || null;
    const size = sp?.sizes?.find((s) => s && String(s._id) === p.sizeId) || null;
    if (!sp || !size) return { ...p, sp, size, variant: null, result: { eligible: false, reasons: ['not_approved'], pricing: null, shelf: { verified: false } } };
    const result = evaluateVariant({
      vendorEnabled: admin.vendorGateOpen(ctx.tenant), branchOn: ctx.branchOn, ignoreGates: !!opts.ignoreGates,
      variant: vByKey.get(p.key) || null, posPriceMinor: admin.livePosPrice(ctx, sp, size, p.packQty),
      stockPacks: opts.skipStock ? Number.MAX_SAFE_INTEGER : stockPacksFrom(stock.get(`${p.subProductId}:${p.sizeId}`), p.packQty),
      quantity: p.quantity, config: ctx.config, now: ctx.now,
      pinnedUnitPriceMinor: opts.pinned?.get(p.key) ?? null,
    });
    return { ...p, sp, size, variant: vByKey.get(p.key) || null, result };
  });
  let basket = null;
  if (lines.every((l) => l.result.eligible)) {
    basket = priceBasket(lines.map((l) => ({
      agreement: l.result.agreement,
      shelf: { baseMinor: l.result.shelf.baseMinor, promoMinor: l.result.shelf.promoMinor },
      quantity: l.quantity,
      pinnedUnitPriceMinor: opts.pinned?.get(l.key) ?? null,
    })), ctx.config);
  }
  return { ctx, lines, basket, eligible: !!basket?.eligible };
}

// ── views ───────────────────────────────────────────────────────────────────

const lineView = (l) => ({
  lineId: l.lineId, subProductId: String(l.subProduct), sizeId: String(l.size), packQty: l.packQty,
  name: l.name, sizeLabel: l.sizeLabel, packLabel: l.packLabel, quantity: l.quantity,
  unitPriceMinor: l.unitPriceMinor, lineTotalMinor: l.lineTotalMinor,
});

async function loadViewContext(reservations) {
  const tenantIds = [...new Set(reservations.map((r) => String(r.tenant)))];
  const [tenants, branches, attempts] = await Promise.all([
    Tenant.find({ _id: { $in: tenantIds } }).select('name posSettings.shops').lean(),
    PickupBranch.find({ $or: reservations.map((r) => ({ tenant: r.tenant, shopId: r.shopId })) }).lean(),
    PickupPaymentAttempt.find({ reservation: { $in: reservations.map((r) => r._id) } }).sort({ createdAt: -1 }).lean(),
  ]);
  return {
    tenants: new Map(tenants.map((t) => [String(t._id), t])),
    branches: new Map(branches.map((b) => [`${b.tenant}:${b.shopId}`, b])),
    attempts,
  };
}

function reservationView(r, vc) {
  const tenant = vc.tenants.get(String(r.tenant));
  const shop = (tenant?.posSettings?.shops || []).find((s) => String(s._id) === r.shopId);
  const branch = vc.branches.get(`${r.tenant}:${r.shopId}`);
  const attempt = r.activeAttempt
    ? vc.attempts.find((a) => String(a._id) === String(r.activeAttempt))
    : vc.attempts.find((a) => String(a.reservation) === String(r._id));
  return {
    id: String(r._id),
    number: r.number,
    state: r.state,
    tenantName: tenant?.name || '',
    branch: {
      name: shop?.name || '',
      address: branch?.address || null,
      hours: branch?.hours || [],
      instructions: branch?.instructions || '',
    },
    pickupWindow: { start: r.pickupWindow?.start || null, end: r.pickupWindow?.end || null },
    holdExpiresAt: r.holdExpiresAt || null,
    confirmDeadline: r.confirmDeadline || null,
    items: (r.items || []).map(lineView),
    totalMinor: r.totalMinor,
    currency: r.currency || 'NGN',
    revision: r.revision,
    pendingRevision: r.pendingRevision ? {
      revision: r.pendingRevision.revision,
      items: r.pendingRevision.items.map(lineView),
      totalMinor: r.pendingRevision.totalMinor,
      previousTotalMinor: r.pendingRevision.previousTotalMinor,
      createdAt: r.pendingRevision.createdAt,
      reason: r.pendingRevision.reason || null,
    } : null,
    payment: attempt ? { state: attempt.state, expiresAt: attempt.expiresAt } : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

async function viewOne(r) {
  return reservationView(r, await loadViewContext([r]));
}

/** POS view: Reservation + firstName, sale, activeAttempt, events. Never email/phone/last name (D10). */
async function posView(r) {
  const vc = await loadViewContext([r]);
  const base = reservationView(r, vc);
  const active = r.activeAttempt ? vc.attempts.find((a) => String(a._id) === String(r.activeAttempt)) : null;
  const [events, sale] = await Promise.all([
    PickupReservationEvent.find({ reservation: r._id }).sort({ seq: 1 }).select('action at actor.role').lean(),
    r.saleRef ? require('../../models/Order').findById(r.saleRef).select('orderNumber').lean() : null,
  ]);
  return {
    ...base,
    firstName: r.customerFirstName || '',
    sale: sale ? { id: String(sale._id), number: sale.orderNumber } : null,
    activeAttempt: active ? {
      id: String(active._id), reference: active.reference, checkoutUrl: active.checkoutUrl,
      amountMinor: active.amountMinor, currency: active.currency, expiresAt: active.expiresAt, state: active.state,
    } : null,
    events: events.map((e) => ({ type: e.action, at: e.at, actorRole: e.actor?.role || null })),
  };
}

// ── public eligibility ──────────────────────────────────────────────────────

async function eligibility(body) {
  const parsed = parseItems(body?.items);
  const variants = await PickupVariant.find({
    approval: 'approved',
    $or: parsed.map((p) => ({ subProduct: p.subProductId, size: p.sizeId, packQty: p.packQty })),
  }).select('tenant shopId subProduct size packQty').lean();
  const byBranch = new Map();
  for (const v of variants) {
    const k = `${v.tenant}:${v.shopId}`;
    if (!byBranch.has(k)) byBranch.set(k, { tenantId: String(v.tenant), shopId: v.shopId, keys: new Set() });
    byBranch.get(k).keys.add(admin.variantKeyOf(v.subProduct, v.size, v.packQty));
  }
  const candidates = [...byBranch.values()].filter((b) => parsed.every((p) => b.keys.has(p.key))).slice(0, 20);
  const branches = [];
  const bestReason = new Map(); // index → 'ok' | 'insufficient_stock' | 'not_available'
  for (const c of candidates) {
    let quote;
    try { quote = await quoteAtBranch(c.tenantId, c.shopId, parsed); } catch (err) {
      if (err.statusCode === 404) continue;
      throw err;
    }
    for (const l of quote.lines) {
      // M3: the public endpoint never says "insufficient_stock" (no stock probing)
      const r = l.result.eligible ? 'ok' : 'not_available';
      if (!bestReason.get(l.index) || r === 'ok') bestReason.set(l.index, r);
    }
    if (!quote.eligible) continue;
    branches.push({
      tenantId: c.tenantId, shopId: c.shopId, tenantName: quote.ctx.tenant.name || '',
      name: quote.ctx.shop.name, address: quote.ctx.branch?.address || null, hours: quote.ctx.branch?.hours || [],
      totalMinor: quote.basket.totalMinor,
    });
  }
  const ineligibleItems = branches.length ? [] : parsed
    .map((p) => ({ index: p.index, reason: bestReason.get(p.index) || 'not_available' }))
    .filter((x) => x.reason !== 'ok');
  branches.sort((a, b) => a.totalMinor - b.totalMinor || a.name.localeCompare(b.name));
  return { eligible: branches.length > 0, branches, ineligibleItems };
}

// ── create ──────────────────────────────────────────────────────────────────

async function nextNumber(session) {
  const c = await PickupCounter.findOneAndUpdate({ _id: 'reservation' }, { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session });
  return `DH-PU-${String(c.seq).padStart(5, '0')}`;
}

function snapshotLines(quote) {
  return quote.lines.map((l, i) => {
    const priced = quote.basket.lines[i];
    return {
      lineId: `L${i + 1}`,
      subProduct: l.subProductId, size: l.sizeId, packQty: l.packQty,
      name: l.sp?.product?.name || l.sp?.sku || '', sizeLabel: l.size?.displayName || l.size?.size || '',
      packLabel: l.packQty === 1 ? 'Single' : `Pack of ${l.packQty}`,
      quantity: l.quantity,
      unitPriceMinor: priced.pickupPriceMinor,
      lineTotalMinor: priced.lineTotalMinor,
      vendorPayoutMinor: priced.vendorPayoutMinor,
      commissionMinor: priced.commissionMinor,
      agreementModel: l.variant?.agreement?.model || null,
      agreementVersion: l.variant?.agreement?.version ?? null,
      shelfPriceMinor: priced.shelfPriceMinor,
    };
  });
}

async function createReservation(req) {
  const { tenantId, shopId } = req.body || {};
  if (!OID.test(String(tenantId)) || !OID.test(String(shopId))) throw new PickupError(400, 'VALIDATION_ERROR', 'tenantId and shopId are required');
  const parsed = parseItems(req.body.items);
  if (await PickupReservation.countDocuments({ customer: req.user._id, state: { $in: OPEN_UNPAID } }) >= MAX_OPEN_PER_CUSTOMER) {
    throw new PickupError(409, 'TOO_MANY_OPEN_RESERVATIONS', `You can have up to ${MAX_OPEN_PER_CUSTOMER} unpaid pickup reservations at a time. Pay for or cancel one first.`);
  }
  let quote;
  try { quote = await quoteAtBranch(tenantId, shopId, parsed); } catch (err) {
    if (err.statusCode === 404) throw new PickupError(404, 'NOT_FOUND', 'Pickup branch not found');
    throw err;
  }
  if (!quote.eligible) {
    const ineligibleItems = quote.lines.filter((l) => !l.result.eligible)
      .map((l) => ({ index: l.index, reason: l.result.reasons.every((x) => x === 'insufficient_stock') ? 'insufficient_stock' : 'not_available' }));
    const reasons = [...new Set(ineligibleItems.length ? ineligibleItems.map((x) => x.reason) : ['not_available'])];
    throw new PickupError(422, 'PICKUP_NOT_ELIGIBLE', 'Pickup is not available for this basket at this shop.', { reasons, ineligibleItems });
  }
  const items = snapshotLines(quote);
  const now = new Date();
  const doc = await PickupReservation.create({
    number: await nextNumber(),
    tenant: quote.ctx.tenant._id,
    shopId: String(quote.ctx.shop._id),
    warehouse: quote.ctx.shop.warehouse,
    customer: req.user._id,
    customerFirstName: String(req.user.firstName || '').trim().split(/\s+/)[0] || '',
    state: 'reserved_unconfirmed',
    revision: 1,
    items,
    totalMinor: items.reduce((a, l) => a + l.lineTotalMinor, 0),
    confirmDeadline: new Date(now.getTime() + quote.ctx.config.confirmDeadlineMinutes * 60000),
  });
  await appendEvent(doc, {
    action: 'create', to: 'reserved_unconfirmed', actor: actorFrom(req, 'customer'), req,
    amounts: { customerTotal: doc.totalMinor, vendorPayout: items.reduce((a, l) => a + l.vendorPayoutMinor, 0), platformMargin: items.reduce((a, l) => a + l.commissionMinor, 0), currency: 'NGN' },
  });
  return viewOne(doc.toObject());
}

// ── customer reads/actions ──────────────────────────────────────────────────

async function ownReservation(req, id) {
  if (!OID.test(String(id))) throw new PickupError(404, 'NOT_FOUND', 'Reservation not found');
  let r = await PickupReservation.findOne({ _id: id, customer: req.user._id }).lean();
  if (!r) throw new PickupError(404, 'NOT_FOUND', 'Reservation not found');
  if (await require('./expiry').expireDue({ _id: r._id })) r = await PickupReservation.findById(r._id).lean();
  return r;
}

async function listMine(req) {
  await require('./expiry').expireDue({ customer: req.user._id });
  const rows = await PickupReservation.find({ customer: req.user._id }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  if (!rows.length) return [];
  const vc = await loadViewContext(rows);
  return rows.map((r) => reservationView(r, vc));
}

async function getMine(req, id) { return viewOne(await ownReservation(req, id)); }

async function issueCode(req, id) {
  const r = await ownReservation(req, id);
  if (!CODE_STATES.includes(r.state)) throw new PickupError(409, 'INVALID_STATE', 'A pickup code is available once the shop has confirmed your order.');
  const token = codes.newToken();
  const codeHash = codes.codeHashOf(token);
  let backupCode;
  let backupHash;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    backupCode = codes.newBackupCode();
    backupHash = codes.backupHashOf(r.shopId, backupCode);
    const clash = await PickupReservation.exists({ tenant: r.tenant, shopId: r.shopId, backupHash, state: { $nin: TERMINAL } });
    if (!clash) break;
    if (attempt === 5) throw new PickupError(503, 'CODE_GENERATION_FAILED', 'Could not generate a pickup code. Try again.');
  }
  const updated = await PickupReservation.findOneAndUpdate(
    { _id: r._id, customer: req.user._id, state: { $in: CODE_STATES } },
    { $set: { codeHash, backupHash } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new PickupError(409, 'INVALID_STATE', 'This reservation changed. Refresh and try again.');
  await appendEvent(updated, { action: 'code_issue', actor: actorFrom(req, 'customer'), req });
  const qrPayload = `dhr1.${token}`;
  const qrSvg = await require('qrcode').toString(qrPayload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return { qrPayload, backupCode, qrSvg };
}

/** Cancel an unpaid reservation (customer or POS). Refused while a payment attempt is live. */
async function cancelReservation(filter, { req, actorKind, reason }) {
  const r = await PickupReservation.findOne(filter).lean();
  if (!r) throw new PickupError(404, 'NOT_FOUND', 'Reservation not found');
  if (!CANCELLABLE.includes(r.state)) throw new PickupError(409, 'INVALID_STATE', 'Only unpaid reservations can be cancelled.');
  if (await PickupPaymentAttempt.exists({ reservation: r._id, state: { $in: LIVE_ATTEMPT } })) {
    throw new PickupError(409, 'PAYMENT_IN_PROGRESS', 'A payment is in progress for this order. Wait for it to finish before cancelling.');
  }
  const session = await mongoose.startSession();
  let out;
  try {
    await session.withTransaction(async () => {
      const updated = await PickupReservation.findOneAndUpdate(
        { _id: r._id, state: r.state, activeAttempt: r.activeAttempt ?? null },
        { $set: { state: 'cancelled', cancelledAt: new Date(), cancelReason: reason || null, holdState: r.holdState === 'held' ? 'released' : r.holdState, pendingRevision: null } },
        { returnDocument: 'after', session },
      ).lean();
      if (!updated) throw new PickupError(409, 'INVALID_STATE', 'This reservation changed. Refresh and try again.');
      if (r.holdState === 'held') await releaseHolds(r, r.items, session);
      await appendEvent(updated, { action: 'cancel', from: r.state, to: 'cancelled', actor: actorFrom(req, actorKind), reason, req }, session);
      out = updated;
    });
  } finally { await session.endSession(); }
  return out;
}

async function cancelMine(req, id) {
  await ownReservation(req, id);
  return viewOne(await cancelReservation({ _id: id, customer: req.user._id }, { req, actorKind: 'customer', reason: 'customer_cancelled' }));
}

async function acceptRevision(req, id, revision) {
  const r = await ownReservation(req, id);
  const rev = Number(revision);
  if (!r.pendingRevision || r.pendingRevision.revision !== rev) throw new PickupError(409, 'INVALID_STATE', 'There is no matching change waiting for you.');
  const removed = r.items.map((line) => {
    const next = r.pendingRevision.items.find((l) => l.lineId === line.lineId);
    return { ...line, quantity: line.quantity - (next?.quantity || 0) };
  }).filter((l) => l.quantity > 0);
  const session = await mongoose.startSession();
  let out;
  try {
    await session.withTransaction(async () => {
      out = await PickupReservation.findOneAndUpdate(
        { _id: r._id, customer: req.user._id, revision: r.revision, 'pendingRevision.revision': rev, state: { $in: ['confirmed_held', 'awaiting_payment'] } },
        { $set: { items: r.pendingRevision.items, totalMinor: r.pendingRevision.totalMinor, revision: rev, pendingRevision: null } },
        { returnDocument: 'after', session },
      ).lean();
      if (!out) throw new PickupError(409, 'INVALID_STATE', 'This reservation changed. Refresh and try again.');
      if (r.holdState === 'held') await releaseHolds(r, removed, session);
      await appendEvent(out, { action: 'revise_accept', actor: actorFrom(req, 'customer'), req }, session);
    });
  } finally { await session.endSession(); }
  return viewOne(out);
}

async function rejectRevision(req, id, revision) {
  const r = await ownReservation(req, id);
  const rev = Number(revision);
  if (!r.pendingRevision || r.pendingRevision.revision !== rev) throw new PickupError(409, 'INVALID_STATE', 'There is no matching change waiting for you.');
  const out = await PickupReservation.findOneAndUpdate(
    { _id: r._id, customer: req.user._id, 'pendingRevision.revision': rev },
    { $set: { pendingRevision: null } }, { returnDocument: 'after' },
  ).lean();
  if (!out) throw new PickupError(409, 'INVALID_STATE', 'This reservation changed. Refresh and try again.');
  await appendEvent(out, { action: 'revise_reject', actor: actorFrom(req, 'customer'), req });
  return viewOne(out);
}

module.exports = {
  parseItems, quoteAtBranch, reservationView, viewOne, posView, loadViewContext,
  eligibility, createReservation, listMine, getMine, issueCode, cancelMine, cancelReservation,
  acceptRevision, rejectRevision, customerReason, normaliseAgreement,
  LIVE_ATTEMPT, CANCELLABLE, TERMINAL, OPEN_UNPAID, MAX_OPEN_PER_CUSTOMER,
};
