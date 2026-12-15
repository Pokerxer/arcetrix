'use strict';
// F1 pickup reconciliation (contract §3.4) — platform admin, read-only.
// Fees are never inferred: an unknown provider fee makes net margin an estimate.
const mongoose = require('mongoose');
const Tenant = require('../../models/Tenant');
const InventoryMovement = require('../../models/InventoryMovement');
const PickupReservation = require('../../models/PickupReservation');
const PickupPaymentAttempt = require('../../models/PickupPaymentAttempt');
const PickupLedgerEntry = require('../../models/PickupLedgerEntry');
const PickupSuspense = require('../../models/PickupSuspense');
const { PickupError, assertStringQuery } = require('./errors');
const { getConfig } = require('./config');
const { feeEstimate } = require('./pricing');

const OID = /^[a-f\d]{24}$/i;
const STATUS = {
  awaiting_payment: ['awaiting_payment'],
  paid_uncollected: ['paid', 'paid_uncollected', 'handed_over'],
  collected: ['collected'],
  refunded: ['refund_pending', 'refunded'],
  cancelled: ['cancelled', 'declined', 'expired_unpaid'],
};
const PAID_STATES = ['paid', 'paid_uncollected', 'handed_over', 'collected', 'refund_pending', 'refunded'];
const FEE_UNKNOWN_AFTER_MS = 7 * 24 * 3600 * 1000;

function sumKind(entries, kind) {
  const plus = entries.filter((e) => e.kind === kind);
  const minus = entries.filter((e) => e.kind === `${kind}_reversal`);
  if ([...plus, ...minus].some((e) => e.amountMinor === null)) return null;
  return plus.reduce((a, e) => a + e.amountMinor, 0) + minus.reduce((a, e) => a + e.amountMinor, 0);
}

async function reconciliation(query = {}) {
  assertStringQuery(query); // L4
  const status = query.status || null;
  if (status && !STATUS[status] && status !== 'suspense') throw new PickupError(400, 'VALIDATION_ERROR', 'Invalid status');
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit, 10) || 50));
  const filter = {};
  if (query.tenantId) {
    if (!OID.test(query.tenantId)) throw new PickupError(400, 'VALIDATION_ERROR', 'Invalid tenantId');
    filter.tenant = new mongoose.Types.ObjectId(query.tenantId);
  }
  if (query.shopId) {
    if (!OID.test(query.shopId)) throw new PickupError(400, 'VALIDATION_ERROR', 'Invalid shopId');
    filter.shopId = query.shopId.toLowerCase();
  }
  const range = {};
  for (const [k, op] of [['from', '$gte'], ['to', '$lte']]) {
    if (!query[k]) continue;
    const d = new Date(query[k]);
    if (Number.isNaN(d.getTime())) throw new PickupError(400, 'VALIDATION_ERROR', `${k} must be a date`);
    range[op] = d;
  }
  if (Object.keys(range).length) filter.createdAt = range;
  if (status && STATUS[status]) filter.state = { $in: STATUS[status] };
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  if (q) {
    if (/^dhp-/i.test(q)) {
      const att = await PickupPaymentAttempt.findOne({ reference: q }).select('reservation').lean();
      filter._id = att ? att.reservation : null;
    } else {
      filter.number = q.toUpperCase();
    }
  }

  const reservations = await PickupReservation.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
  const ids = reservations.map((r) => r._id);
  const [ledger, attempts, suspense, tenants, movements, config] = await Promise.all([
    PickupLedgerEntry.find({ reservation: { $in: ids } }).lean(),
    PickupPaymentAttempt.find({ reservation: { $in: ids } }).sort({ createdAt: -1 }).lean(),
    PickupSuspense.find({ $or: [{ reservation: { $in: ids } }, ...(filter.tenant || q || filter.shopId ? [] : [{ reservation: null }])] }).lean(),
    Tenant.find({ _id: { $in: [...new Set(reservations.map((r) => String(r.tenant)))] } }).select('name posSettings.shops').lean(),
    InventoryMovement.find({ relatedOrder: { $in: reservations.map((r) => r.saleRef).filter(Boolean) } }).select('relatedOrder').lean(),
    getConfig(),
  ]);
  const sales = await require('../../models/Order').find({ _id: { $in: reservations.map((r) => r.saleRef).filter(Boolean) } }).select('accountingStatus').lean();
  const journalPosted = new Set(sales.filter((o) => o.accountingStatus === 'posted').map((o) => String(o._id)));
  const tById = new Map(tenants.map((t) => [String(t._id), t]));
  const now = Date.now();

  const rows = reservations.map((r) => {
    const id = String(r._id);
    const entries = ledger.filter((e) => String(e.reservation) === id);
    const att = attempts.filter((a) => String(a.reservation) === id);
    const verified = att.find((a) => a.state === 'verified') || null;
    const shown = verified || att[0] || null;
    const openSuspense = suspense.filter((s) => String(s.reservation) === id && !['refunded', 'closed', 'applied_by_admin'].includes(s.state));
    const paid = sumKind(entries, 'customer_payment') ?? 0;
    const payout = sumKind(entries, 'vendor_payout_payable') ?? 0;
    const commission = sumKind(entries, 'dh_commission') ?? 0;
    const feeRows = entries.filter((e) => e.kind === 'provider_fee');
    const fee = feeRows.length ? sumKind(entries, 'provider_fee') : null;
    const commissionRows = entries.filter((e) => e.kind === 'dh_commission');
    const balanced = paid === payout + commission;
    const tenant = tById.get(String(r.tenant));
    const shop = (tenant?.posSettings?.shops || []).find((s) => String(s._id) === r.shopId);
    const hasMove = r.saleRef && movements.some((m) => String(m.relatedOrder) === String(r.saleRef));
    const isPaid = PAID_STATES.includes(r.state);
    let flag = null;
    if (entries.length && !balanced) flag = 'out_of_balance';
    else if (commissionRows.length > 1) flag = 'duplicate_commission';
    else if ((isPaid && !r.saleRef) || (paid > 0 && !r.saleRef)) flag = 'missing_sale';
    else if (r.saleRef && !hasMove) flag = 'missing_stock';
    else if (r.saleRef && !journalPosted.has(String(r.saleRef))) flag = 'journal_missing'; // vendor books not posted (retry: settlement.postSaleJournal)
    else if (openSuspense.length) flag = 'suspense_open';
    else if (r.state === 'paid_uncollected') flag = 'uncollected_overdue';
    else if (isPaid && fee === null && verified?.verifiedAt && now - new Date(verified.verifiedAt) > FEE_UNKNOWN_AFTER_MS) flag = 'fee_unknown';
    const feeForMargin = fee ?? (paid > 0 ? feeEstimate(paid, config) : 0);
    return {
      reservationId: id, number: r.number, reference: shown?.reference || null,
      tenantName: tenant?.name || '', branchName: shop?.name || '', provider: shown?.provider || null,
      state: r.state, createdAt: r.createdAt, verifiedAt: verified?.verifiedAt || null, collectedAt: r.collectedAt || null,
      customerPaidMinor: paid, vendorPayoutMinor: payout, providerFeeMinor: fee, marginMinor: commission - feeForMargin,
      agreementVersion: r.items?.[0]?.agreementVersion ?? null,
      links: {
        sale: r.saleRef ? String(r.saleRef) : null,
        stock: hasMove ? String(movements.find((m) => String(m.relatedOrder) === String(r.saleRef))._id) : null,
        commission: commissionRows[0] ? String(commissionRows[0]._id) : null,
      },
      ledger: openSuspense.length ? 'suspense' : (balanced ? 'balanced' : 'out_of_balance'),
      flag,
      _fee: fee, _feeEstimate: fee === null && paid > 0, _commission: commission,
    };
  });

  let filtered = rows;
  if (status === 'suspense') filtered = filtered.filter((r) => r.ledger === 'suspense');
  if (query.exceptionsOnly === 'true' || query.exceptionsOnly === true) filtered = filtered.filter((r) => r.flag);

  const totals = {
    customerPaidMinor: 0, vendorPayoutMinor: 0, commissionMinor: 0, knownFeesMinor: 0, unknownFeeCount: 0,
    netMarginMinor: 0, netMarginIsEstimate: false, refundsMinor: 0, count: filtered.length,
  };
  for (const r of filtered) {
    totals.customerPaidMinor += r.customerPaidMinor;
    totals.vendorPayoutMinor += r.vendorPayoutMinor;
    totals.commissionMinor += r._commission;
    if (r._fee !== null) totals.knownFeesMinor += r._fee;
    if (r._feeEstimate) { totals.unknownFeeCount += 1; totals.netMarginIsEstimate = true; }
    totals.netMarginMinor += r.marginMinor;
  }
  totals.refundsMinor = ledger.filter((e) => e.kind === 'customer_payment_reversal' && filtered.some((r) => r.reservationId === String(e.reservation)))
    .reduce((a, e) => a - e.amountMinor, 0);

  const exceptions = [
    ...filtered.filter((r) => r.flag).map((r) => ({ flag: r.flag, reservationId: r.reservationId, suspenseId: null, detail: `${r.number}: ${r.flag.replace(/_/g, ' ')}` })),
    ...suspense.filter((s) => !['refunded', 'closed', 'applied_by_admin'].includes(s.state))
      .map((s) => ({ flag: 'suspense_open', reservationId: s.reservation ? String(s.reservation) : null, suspenseId: String(s._id), detail: `${s.kind}: ${s.detail || s.reference}` })),
  ];
  const strip = ({ _fee, _feeEstimate, _commission, ...row }) => row;
  return {
    totals,
    rows: filtered.slice((page - 1) * limit, page * limit).map(strip),
    exceptions,
    total: filtered.length,
    page,
    limit,
  };
}

module.exports = { reconciliation, STATUS };
