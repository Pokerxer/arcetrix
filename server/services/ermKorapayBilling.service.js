'use strict';
// Vendor (tenant) ERM subscriptions paid through Korapay.
//
// Korapay has no subscriptions, so each paid period is a one-off checkout the
// tenant starts from Settings → Billing. Rules (agreed 2026-12-01) are in
// docs/superpowers/specs/RESUME-erm-korapay-billing.md:
//   • prepay 1/3/6/12 months; price computed here, never from the client
//   • same plan + same add-ons while paid → added to the current end date;
//     any change → new period starts at payment (no proration)
//   • each ErmPayment is applied exactly once (pending → paid claim)
//   • expiry is computed in entitlements.service (3-day grace, then read-only)

const crypto = require('crypto');
const { ValidationError } = require('../utils/errors');
const { ERM_PLANS, getAddOnConfig, ADD_ON_TYPES } = require('../config/erm-plans');
const { adminBaseUrl } = require('./tenantOwnerAccess.service');

const ALLOWED_MONTHS = [1, 3, 6, 12];
const SOLD_PLANS = ['starter', 'growth', 'pro', 'enterprise', 'venue'];
const MAX_ADD_ON_QUANTITY = 20;
const MAX_TENANT_RETRIES = 5;

function addMonths(date, months) {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

function normalizeAddOns(input) {
  const rows = [];
  for (const type of ADD_ON_TYPES) {
    const raw = input?.[type];
    if (raw === undefined || raw === null || raw === '') continue;
    const quantity = Number(raw);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_ADD_ON_QUANTITY) {
      throw new ValidationError(`Add-on quantity must be a whole number from 0 to ${MAX_ADD_ON_QUANTITY}.`);
    }
    if (quantity > 0) rows.push({ type, quantity });
  }
  return rows;
}

function addOnKey(rows) {
  const totals = {};
  for (const row of rows || []) {
    if (!row?.type) continue;
    totals[row.type] = (totals[row.type] || 0) + (Number(row.quantity) || 1);
  }
  return ADD_ON_TYPES.map((t) => `${t}:${totals[t] || 0}`).join(',');
}

function isPaidAndCurrent(tenant, now) {
  return tenant.billingProvider === 'korapay' &&
    tenant.subscriptionStatus === 'active' &&
    tenant.currentPeriodEnd && new Date(tenant.currentPeriodEnd) > now;
}

/** Price and period for a renewal, computed against the tenant as it is now. */
function quoteRenewal(tenant, { planKey, months, addOns } = {}, now = new Date()) {
  const plan = SOLD_PLANS.includes(planKey) ? ERM_PLANS[planKey] : null;
  if (!plan) throw new ValidationError('Choose a plan: Starter, Growth, Pro, Enterprise or Venue.');

  const term = Number(months);
  if (!ALLOWED_MONTHS.includes(term)) throw new ValidationError('You can pay for 1, 3, 6 or 12 months.');

  const rows = normalizeAddOns(addOns);
  if (rows.length && !plan.addOnsAllowed) {
    throw new ValidationError(`Extra shops and warehouses (add-ons) are not available on the ${plan.label} plan.`);
  }

  const lines = [{ label: `${plan.label} plan`, monthly: plan.priceMonthly, quantity: 1 }];
  for (const row of rows) {
    const config = getAddOnConfig(row.type);
    lines.push({ label: config.label, monthly: config.priceMonthly, quantity: row.quantity });
  }
  const monthlyTotal = lines.reduce((sum, l) => sum + l.monthly * l.quantity, 0);

  const extend = isPaidAndCurrent(tenant, now) &&
    tenant.plan === planKey &&
    addOnKey(tenant.addOns) === addOnKey(rows);
  const startsAt = extend ? new Date(tenant.currentPeriodEnd) : new Date(now.getTime());

  return {
    planKey,
    months: term,
    addOns: rows,
    lines,
    monthlyTotal,
    amount: monthlyTotal * term,
    currency: 'NGN',
    appliesAs: extend ? 'extend' : 'restart',
    startsAt,
    endsAt: addMonths(startsAt, term),
  };
}

/** Record the payment, then open a Korapay checkout for it. */
async function startRenewal(tenant, input, deps = {}) {
  const ErmPayment = deps.ErmPayment || require('../models/ErmPayment');
  const payments = deps.payments || require('./payment.service');
  const now = deps.now || new Date();

  const quote = quoteRenewal(tenant, input, now);
  const email = tenant.contactEmail || tenant.email || deps.payerEmail;
  if (!email) throw new ValidationError('Add a business contact email before paying.');

  const reference = `DHERM-${crypto.randomUUID()}`;
  await ErmPayment.create({
    tenant: tenant._id,
    reference,
    planKey: quote.planKey,
    months: quote.months,
    addOns: quote.addOns,
    amount: quote.amount,
    currency: quote.currency,
    createdBy: deps.userId,
  });

  const callbackUrl = `${adminBaseUrl(deps.env || process.env)}/settings/billing?korapay=${encodeURIComponent(reference)}`;
  let charge;
  try {
    charge = await payments.createKorapayCharge(
      quote.amount,
      email,
      { kind: 'erm_subscription', tenantId: String(tenant._id), reference },
      { reference, callbackUrl },
    );
  } catch (err) {
    await ErmPayment.updateOne({ reference }, { $set: { status: 'failed', issue: err.message } });
    throw err;
  }

  await ErmPayment.updateOne({ reference }, { $set: { authorizationUrl: charge.authorizationUrl } });
  return { authorizationUrl: charge.authorizationUrl, reference, amount: quote.amount };
}

/**
 * Confirm a Korapay charge and apply it to the tenant — exactly once.
 * Safe to call from the webhook AND the return page in any order.
 * @returns {{status: 'paid'|'pending'|'needs_review'|'unknown', alreadyApplied?: boolean, periodEnd?: Date}}
 */
async function settleRenewal(reference, deps = {}) {
  const ErmPayment = deps.ErmPayment || require('../models/ErmPayment');
  const Tenant = deps.Tenant || require('../models/Tenant');
  const payments = deps.payments || require('./payment.service');
  const now = deps.now || new Date();

  const payment = await ErmPayment.findOne({ reference });
  if (!payment) return { status: 'unknown' };
  if (payment.status === 'paid') return { status: 'paid', alreadyApplied: true, periodEnd: payment.periodEnd };
  if (payment.status !== 'pending') return { status: payment.status };

  const charge = await payments.verifyKorapayCharge(reference);
  if (!charge?.success) return { status: 'pending' };

  const paidAmount = Number(charge.data?.amount);
  if (charge.data?.currency !== 'NGN' || !(paidAmount >= payment.amount - 0.01)) {
    await ErmPayment.updateOne({ reference }, {
      $set: { status: 'needs_review', paidAmount, issue: `Korapay reported ${charge.data?.currency} ${paidAmount}; expected NGN ${payment.amount}` },
    });
    return { status: 'needs_review' };
  }

  const claimed = await ErmPayment.findOneAndUpdate(
    { _id: payment._id, status: 'pending' },
    { $set: { status: 'paid', paidAt: now, paidAmount } },
    { new: true },
  );
  if (!claimed) return { status: 'paid', alreadyApplied: true };

  // Optimistic concurrency on billingRevision so two payments settling at once
  // cannot both extend from the same end date.
  for (let attempt = 0; attempt < MAX_TENANT_RETRIES; attempt += 1) {
    const tenant = await Tenant.findById(payment.tenant);
    if (!tenant) throw new Error(`ErmPayment ${reference} references a missing tenant`);
    const quote = quoteRenewal(tenant, {
      planKey: payment.planKey,
      months: payment.months,
      addOns: Object.fromEntries((payment.addOns || []).map((r) => [r.type, r.quantity])),
    }, now);

    const set = {
      plan: payment.planKey,
      subscriptionStatus: 'active',
      billingProvider: 'korapay',
      currentPeriodEnd: quote.endsAt,
      addOns: quote.addOns,
      cancelAtPeriodEnd: false,
    };
    if (quote.appliesAs === 'restart') set.currentPeriodStart = quote.startsAt;

    const revision = tenant.billingRevision || 0;
    const result = await Tenant.updateOne(
      { _id: tenant._id, billingRevision: revision },
      { $set: set, $unset: { trialEndsAt: '' }, $inc: { billingRevision: 1 } },
    );
    if (result.matchedCount === 1 || result.modifiedCount === 1) {
      await ErmPayment.updateOne({ reference }, {
        $set: { appliedAs: quote.appliesAs, periodStart: quote.startsAt, periodEnd: quote.endsAt },
      });
      return { status: 'paid', periodEnd: quote.endsAt };
    }
  }
  // Paid but not applied: leave evidence for an operator rather than lose it.
  await ErmPayment.updateOne({ reference }, { $set: { status: 'needs_review', issue: 'Paid; tenant update conflicted repeatedly' } });
  return { status: 'needs_review' };
}

const isErmReference = (reference) => typeof reference === 'string' && reference.startsWith('DHERM-');

module.exports = {
  quoteRenewal,
  startRenewal,
  settleRenewal,
  isErmReference,
  addMonths,
  ALLOWED_MONTHS,
  SOLD_PLANS,
};
