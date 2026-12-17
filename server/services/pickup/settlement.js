'use strict';
// pickupSettlement.settle() — the ONLY path to `paid` (04 §3, 05 §3.4).
// Always re-verifies with the provider (a webhook or a poll is only a trigger),
// checks reference + amount + currency against the attempt, then in ONE
// transaction: attempt → verified, reservation awaiting_payment → paid,
// hold → one stock deduction, one POS sale (channel 'pickup', the pickup
// snapshot, no splitPOSRevenue, no cash/bank tender, accounting deferred),
// ledger rows (customer_payment, vendor_payout_payable, dh_commission,
// provider_fee unknown). Duplicate / late / mismatch / unknown references
// become PickupSuspense rows — never a second sale, deduction or commission.
const mongoose = require('mongoose');
const PickupReservation = require('../../models/PickupReservation');
const PickupPaymentAttempt = require('../../models/PickupPaymentAttempt');
const PickupLedgerEntry = require('../../models/PickupLedgerEntry');
const PickupSuspense = require('../../models/PickupSuspense');
const Order = require('../../models/Order');
const SubProduct = require('../../models/SubProduct');
const InventoryMovement = require('../../models/InventoryMovement');
const { providerFor } = require('./paymentProvider');
const { consumeHolds, releaseHolds } = require('./holds');
const { appendEvent } = require('./events');

const LIVE = ['pending', 'uncertain'];
class Divert extends Error {
  constructor(kind, detail) { super(detail); this.kind = kind; }
}

async function toSuspense({ provider, reference, kind, v, attempt, reservation, detail }) {
  await PickupSuspense.updateOne(
    { provider, reference },
    { $setOnInsert: {
      provider, reference, kind, state: 'open',
      amountMinor: Number.isSafeInteger(v?.amountMinor) ? v.amountMinor : null,
      currency: v?.currency || null,
      reservation: reservation?._id || attempt?.reservation || null,
      paymentAttempt: attempt?._id || null,
      tenant: reservation?.tenant || attempt?.tenant || null,
      shopId: reservation?.shopId || attempt?.shopId || null,
      detail: detail || '',
    } },
    { upsert: true },
  );
}

/** Release a dead attempt: attempt → state, reservation back to confirmed_held. */
async function closeAttempt(attempt, state, providerStatus) {
  const closed = await PickupPaymentAttempt.findOneAndUpdate(
    { _id: attempt._id, state: { $in: LIVE } },
    { $set: { state, providerStatus: providerStatus || state }, $unset: { live: 1 } },
    { returnDocument: 'after' },
  ).lean();
  if (closed) {
    const res = await PickupReservation.findOneAndUpdate(
      { _id: attempt.reservation, state: 'awaiting_payment', activeAttempt: attempt._id },
      { $set: { state: 'confirmed_held', activeAttempt: null } },
      { returnDocument: 'after' },
    ).lean();
    if (res) await appendEvent(res, { action: 'link_supersede', from: 'awaiting_payment', to: 'confirmed_held', actor: { kind: 'system' }, paymentAttempt: attempt._id, paymentReference: attempt.reference, reason: state });
  }
  return closed;
}

async function markUncertain(attempt) {
  await PickupPaymentAttempt.updateOne({ _id: attempt._id, state: 'pending' }, { $set: { state: 'uncertain', live: true } });
}

function buildOrder(res, subjects) {
  const total = res.items.reduce((a, l) => a + l.lineTotalMinor, 0);
  const order = new Order({
    orderNumber: `${res.number}-S`,
    user: res.customer,
    tenant: res.tenant,
    source: 'pos',
    channel: 'pickup',
    pickupReservation: res._id,
    settlementOwner: 'platform',
    paymentAccount: 'platform',
    status: 'confirmed',
    confirmedAt: new Date(),
    items: res.items.map((l) => ({
      product: subjects.get(String(l.subProduct)),
      subproduct: l.subProduct,
      size: l.size,
      tenant: res.tenant,
      warehouse: res.warehouse,
      productName: l.name,
      sizeName: l.sizeLabel,
      packaging: l.packLabel,
      quantity: l.quantity,
      priceAtPurchase: l.unitPriceMinor / 100,
      itemSubtotal: l.lineTotalMinor / 100,
      tenantRevenueShare: l.vendorPayoutMinor / 100,
      platformCommission: l.commissionMinor / 100,
      vendorPriceAtPurchase: subjects.unitCost ? subjects.unitCost(l) : 0, // unit COST, not the payout (payout = tenantRevenueShare)
      revenuePolicyVersion: `pickup-${l.agreementModel || 'unknown'}-v${l.agreementVersion ?? 0}`,
      revenueBasisAmount: l.lineTotalMinor / 100,
      discountFunding: l.agreementModel === 'commission_pct' ? 'shared_by_agreement' : 'platform',
    })),
    subtotal: total / 100,
    totalAmount: total / 100,
    currency: 'NGN',
    paymentMethod: 'card', // paid to the DrinksHarbour gateway account, never the shop's till
    paymentStatus: 'paid',
    // L8: the vendor sees the pickup customer's FIRST NAME only (orderAccess
    // tenant projection drops `user`; it shows paymentDetails.customer).
    paymentDetails: { method: 'card', customer: { firstName: res.customerFirstName || '' } },
  });
  // The tenant-side marketplace journal is NOT the POS tender journal; the
  // default post-save accounting would post a till tender, so it is deferred.
  order.$locals.deferAccounting = true;
  return order;
}

/**
 * Settle a provider reference. Safe to call any number of times, concurrently.
 * @returns {Promise<{outcome:'settled'|'already_settled'|'pending'|'failed'|'uncertain'|'suspense'|'ignored', reservationId?}>}
 */
async function settle(providerName, reference, opts = {}) {
  if (typeof reference !== 'string' || !reference.startsWith('dhp-')) return { outcome: 'ignored' };
  const attempt = await PickupPaymentAttempt.findOne({ reference }).lean();
  const provider = providerFor(attempt?.provider || providerName);
  let v;
  try { v = await provider.verify(reference); } catch {
    if (attempt) await markUncertain(attempt);
    return { outcome: 'uncertain', reservationId: attempt ? String(attempt.reservation) : undefined };
  }
  if (!attempt) {
    if (v.status === 'success') {
      await toSuspense({ provider: provider.name, reference, kind: 'unknown_reference', v, detail: 'Verified payment with no pickup attempt' });
      return { outcome: 'suspense' };
    }
    return { outcome: 'ignored' };
  }
  const reservationId = String(attempt.reservation);
  const gatewayStatus = v.gatewayStatus || v.status || null;
  if (v.status === 'failed') {
    // H1: only a final failed/reversed gets here. The expiry sweep passes
    // failedState 'expired' — it never marks an attempt 'failed' itself.
    await closeAttempt(attempt, opts.failedState || 'failed', gatewayStatus || 'failed');
    return { outcome: 'failed', reservationId, gatewayStatus };
  }
  // abandoned / ongoing / pending / processing / queued / unknown: the link
  // stays live and the reservation stays awaiting_payment (H1).
  if (v.status !== 'success') return { outcome: 'pending', reservationId, gatewayStatus };

  const reservation = await PickupReservation.findById(attempt.reservation).lean();
  const metaId = v.metadata?.reservationId;
  if (v.reference !== reference || v.amountMinor !== attempt.amountMinor || v.currency !== attempt.currency
    || (metaId && String(metaId) !== reservationId)) {
    const flipped = await PickupPaymentAttempt.findOneAndUpdate(
      { _id: attempt._id, state: { $in: [...LIVE, 'expired', 'superseded', 'failed'] } },
      { $set: { state: 'mismatch', providerStatus: 'success' }, $unset: { live: 1 } },
    );
    await toSuspense({ provider: provider.name, reference, kind: 'mismatch', v, attempt, reservation,
      detail: `Expected ${attempt.amountMinor} ${attempt.currency}, provider reported ${v.amountMinor} ${v.currency}` });
    if (flipped && reservation) await appendEvent(reservation, { action: 'payment_mismatch', actor: { kind: 'gateway' }, paymentAttempt: attempt._id, paymentReference: reference });
    return { outcome: 'suspense', reservationId };
  }
  if (attempt.state === 'verified' && reservation?.saleRef) return { outcome: 'already_settled', reservationId };

  const spDocs = await SubProduct.find({ _id: { $in: (reservation?.items || []).map((l) => l.subProduct) } }).select('product costPrice').lean();
  const subjects = new Map(spDocs.map((s) => [String(s._id), s.product]));
  // Unit cost for COGS (vendorPriceAtPurchase means COST everywhere else: POS,
  // goodsCostBasis, warehouse profit, refund COGS) — Size.costPrice, else SubProduct.costPrice.
  const sizeCost = new Map((await require('../../models/Size').find({ _id: { $in: (reservation?.items || []).map((l) => l.size).filter(Boolean) } })
    .select('costPrice').lean()).map((z) => [String(z._id), Number(z.costPrice) || 0]));
  const spCost = new Map(spDocs.map((s) => [String(s._id), Number(s.costPrice) || 0]));
  subjects.unitCost = (l) => (sizeCost.get(String(l.size)) || spCost.get(String(l.subProduct)) || 0) * (l.packQty || 1);
  const session = await mongoose.startSession();
  let diverted = null;
  try {
    await session.withTransaction(async () => {
      diverted = null;
      const att = await PickupPaymentAttempt.findOneAndUpdate(
        { _id: attempt._id, state: { $in: LIVE } },
        { $set: { state: 'verified', verifiedAt: new Date(), providerStatus: 'success', providerFeeMinor: Number.isSafeInteger(v.feeMinor) ? v.feeMinor : null }, $unset: { live: 1 } },
        { returnDocument: 'after', session },
      ).lean();
      if (!att) {
        const now = await PickupPaymentAttempt.findById(attempt._id).session(session).lean();
        if (now?.state === 'verified') throw new Divert('already', 'already settled');
        const paid = await PickupReservation.exists({ _id: attempt.reservation, saleRef: { $ne: null } }).session(session);
        if (paid) throw new Divert('duplicate', `Second payment for an already paid reservation (link ${now?.state})`);
        throw new Divert('late', `Payment verified on a ${now?.state || 'missing'} link`);
      }
      const res = await PickupReservation.findOneAndUpdate(
        { _id: attempt.reservation, state: 'awaiting_payment', activeAttempt: attempt._id, revision: attempt.revision, pendingRevision: null },
        { $set: { state: 'paid', paidAt: new Date() } },
        { returnDocument: 'after', session },
      ).lean();
      if (!res) {
        const cur = await PickupReservation.findById(attempt.reservation).session(session).lean();
        if (cur?.saleRef) throw new Divert('duplicate', `Reservation ${cur.number} was already paid`);
        throw new Divert('late', `Reservation ${cur?.number || reservationId} is ${cur?.state || 'missing'}`);
      }
      let moves;
      try { moves = await consumeHolds(res, session); } catch (err) {
        if (err.code === 'INSUFFICIENT_STOCK') throw new Divert('unfulfillable', 'paid_unfulfillable: stock no longer available');
        throw err;
      }
      const order = buildOrder(res, subjects);
      await order.save({ session });
      const unitPrice = new Map(res.items.map((l) => [`${l.subProduct}:${l.size}`, l.unitPriceMinor / 100 / (l.packQty || 1)]));
      await InventoryMovement.create(moves.map((m) => ({
        subProduct: m.subProduct, tenant: res.tenant, warehouse: res.warehouse, product: subjects.get(String(m.subProduct)),
        size: m.size, type: 'sold', category: 'out', quantity: m.units, quantityBefore: m.before, quantityAfter: m.after,
        reference: order.orderNumber, referenceType: 'order', relatedOrder: order._id, sellingPrice: unitPrice.get(`${m.subProduct}:${m.size}`),
        performedBy: res.customer, performedAt: new Date(), source: 'order', status: 'confirmed',
        notes: `Pickup sale ${res.number} (paid to DrinksHarbour)`,
      })), { session, ordered: true });
      const L = res.items.reduce((a, l) => a + l.lineTotalMinor, 0);
      const V = res.items.reduce((a, l) => a + l.vendorPayoutMinor, 0);
      const C = res.items.reduce((a, l) => a + l.commissionMinor, 0);
      const base = { reservation: res._id, tenant: res.tenant, shopId: res.shopId, currency: 'NGN', provider: provider.name, reference, paymentAttempt: attempt._id, agreementVersion: res.items[0]?.agreementVersion ?? null };
      const key = (kind) => `pickup:${res._id}:${reference}:${kind}`;
      await PickupLedgerEntry.create([
        { ...base, kind: 'customer_payment', amountMinor: L, idempotencyKey: key('customer_payment') },
        { ...base, kind: 'vendor_payout_payable', amountMinor: V, idempotencyKey: key('vendor_payout_payable') },
        { ...base, kind: 'dh_commission', amountMinor: C, idempotencyKey: key('dh_commission') },
        { ...base, kind: 'provider_fee', amountMinor: Number.isSafeInteger(v.feeMinor) ? v.feeMinor : null, idempotencyKey: key('provider_fee') },
      ], { session, ordered: true });
      const final = await PickupReservation.findOneAndUpdate(
        { _id: res._id }, { $set: { saleRef: order._id, holdState: 'consumed' } }, { returnDocument: 'after', session },
      ).lean();
      await appendEvent(final, {
        action: 'payment_verified', from: 'awaiting_payment', to: 'paid', actor: { kind: 'gateway' },
        paymentAttempt: attempt._id, paymentReference: reference,
        amounts: { customerTotal: L, vendorPayout: V, platformMargin: C, providerFee: Number.isSafeInteger(v.feeMinor) ? v.feeMinor : null, currency: 'NGN' },
      }, session);
      const { recalcSubProductStock } = require('../warehouseStock.helpers');
      for (const sp of new Set(moves.map((m) => String(m.subProduct)))) await recalcSubProductStock(sp, session, res.tenant);
    });
  } catch (err) {
    if (!(err instanceof Divert)) throw err;
    diverted = err;
  } finally {
    await session.endSession();
  }
  if (!diverted) {
    await postSaleJournal(reservationId); // after commit; never fails settlement
    return { outcome: 'settled', reservationId };
  }
  if (diverted.kind === 'already') return { outcome: 'already_settled', reservationId };
  if (diverted.kind === 'unfulfillable') {
    await PickupPaymentAttempt.updateOne({ _id: attempt._id, state: { $in: LIVE } }, { $set: { state: 'mismatch', providerStatus: 'success' }, $unset: { live: 1 } });
    await toSuspense({ provider: provider.name, reference, kind: 'unfulfillable', v, attempt, reservation, detail: diverted.message });
    await moveToRefundPending(attempt, reference); // M2 — outside the aborted transaction
    return { outcome: 'suspense', reservationId };
  }
  await PickupPaymentAttempt.updateOne({ _id: attempt._id }, { $set: { providerStatus: 'success' } });
  await toSuspense({ provider: provider.name, reference, kind: diverted.kind === 'duplicate' ? 'duplicate' : 'late', v, attempt, reservation, detail: diverted.message });
  return { outcome: 'suspense', reservationId };
}

/**
 * M2: a verified payment whose stock is gone. The customer paid, so the order
 * must never read as expired_unpaid: conditionally move awaiting_payment →
 * refund_pending, release the hold, record an event. No sale, no deduction.
 */
async function moveToRefundPending(attempt, reference) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const filter = { _id: attempt.reservation, state: 'awaiting_payment', activeAttempt: attempt._id, saleRef: null };
      const cur = await PickupReservation.findOne(filter).session(session).lean();
      if (!cur) return;
      const held = cur.holdState === 'held';
      const u = await PickupReservation.findOneAndUpdate(
        { ...filter, holdState: cur.holdState },
        { $set: { state: 'refund_pending', refundRequestedAt: new Date(), pendingRevision: null, holdState: held ? 'released' : cur.holdState } },
        { returnDocument: 'after', session },
      ).lean();
      if (!u) return;
      if (held) await releaseHolds(cur, cur.items, session);
      await appendEvent(u, { action: 'payment_unfulfillable', from: 'awaiting_payment', to: 'refund_pending', actor: { kind: 'gateway' },
        paymentAttempt: attempt._id, paymentReference: reference, reason: 'paid_unfulfillable' }, session);
    });
  } finally { await session.endSession(); }
}

/**
 * M1: Paystack webhook dispatch for `dhp-` references (called after the HMAC
 * check). Never throws — a webhook is always acknowledged. When the feature is
 * off, or the provider is unconfigured/refused, the payment is parked as a
 * PickupSuspense row (feature_off / unknown_reference) — no sale, no stock, no
 * ledger. The event amount is recorded as reported (unverified).
 */
async function handleWebhook(data = {}, env = process.env) {
  const reference = data.reference;
  const park = async (kind, detail) => {
    const attempt = await PickupPaymentAttempt.findOne({ reference }).lean();
    await toSuspense({ provider: 'paystack', reference, kind, attempt,
      v: { amountMinor: Number.isSafeInteger(data.amount) ? data.amount : null, currency: typeof data.currency === 'string' ? data.currency : null },
      detail });
    return { outcome: 'suspense', kind };
  };
  try {
    if (typeof reference !== 'string' || !reference.startsWith('dhp-')) return { outcome: 'ignored' };
    if (env.PICKUP_FEATURE_ENABLED !== 'true') return await park('feature_off', 'charge.success received while pickup is switched off — nothing settled');
    try {
      return await settle('paystack', reference);
    } catch (err) {
      if (err?.code !== 'PAYMENT_PROVIDER_NOT_CONFIGURED') throw err;
      return await park('unknown_reference', `Provider refused: ${err.message}`);
    }
  } catch (err) {
    console.error('[pickup-webhook]', reference, err?.message);
    return { outcome: 'error' };
  }
}

/** Expiry guard (M2): verified money or an unresolved suspense row on this reservation. */
/**
 * Tenant-side journal for a pickup sale, posted AFTER the settlement commit
 * (design 04 §3.3, marketplace pattern): Dr 1300 due from DrinksHarbour (payout),
 * Dr 6500 commission, Cr 4000 gross revenue; COGS Dr 5000 / Cr 1200 at cost.
 * Idempotent: skips an order already `posted`, and JournalEntry is unique on
 * (tenant, refDoc, entryType). A failure leaves accountingStatus 'needs_review'
 * (reconciliation flag `journal_missing`) and is retried by calling this again.
 */
async function postSaleJournal(reservationId) {
  try {
    const res = await PickupReservation.findById(reservationId).select('saleRef').lean();
    if (!res?.saleRef) return false;
    const order = await Order.findById(res.saleRef);
    if (!order || order.channel !== 'pickup' || order.accountingStatus === 'posted') return false;
    await require('../accounting.orders').captureOrderAccounting(order);
    return true;
  } catch (err) {
    console.warn('[pickup] sale journal not posted:', err?.message || err);
    return false;
  }
}

async function hasMoneySignal(reservationId) {
  const [att, sus] = await Promise.all([
    PickupPaymentAttempt.exists({ reservation: reservationId, $or: [{ state: 'verified' }, { providerStatus: 'success' }] }),
    PickupSuspense.exists({ reservation: reservationId, state: { $in: ['open', 'refund_required', 'refund_pending'] } }),
  ]);
  return !!(att || sus);
}

module.exports = { _buildOrder: buildOrder, postSaleJournal, settle, closeAttempt, markUncertain, toSuspense, moveToRefundPending, handleWebhook, hasMoneySignal };
