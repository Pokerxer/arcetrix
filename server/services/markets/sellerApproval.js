'use strict';
// Permission to sell is separate from signup and draft catalogues.
// An approval is scoped to { tenantId, marketId, locationId } and has one record per dimension.
const { marketError } = require('./errors');

const DIMENSIONS = Object.freeze([
  'seller',            // legal entity, KYC of the retailer
  'dispatchLocation',  // the premises goods leave from
  'alcoholCategories', // which categories (beer/wine/spirits) are permitted
  'supplyProvenance',  // supplier + duty-paid stock evidence
  'licence',           // premises/retail licence or local filing
  'productLabels',     // exact-variant label compliance
  'ageCheckPolicy',    // how age is checked at sale and handover
  'deliveryCoverage',  // approved postcodes for this location
  'paymentReadiness',  // retailer's own payment account can take + refund payments
]);
// These lapse: a licence or payment account without an expiry date cannot be approved.
const EXPIRY_REQUIRED = new Set(['licence', 'paymentReadiness']);
const DAY = 86400000;

// Sensitive documents must live in private storage, referenced by key — never a public URL.
function isPrivateRef(ref) {
  return typeof ref === 'string' && /^private:[\w./-]+$/.test(ref);
}

function checkDimension(name, rec, now) {
  if (!rec || rec.status === 'pending' || rec.status == null) return 'missing';
  if (rec.status === 'rejected') return 'rejected';
  if (rec.status !== 'approved') return 'missing';
  const evidence = Array.isArray(rec.evidence) ? rec.evidence : [];
  if (!evidence.length || !evidence.every((e) => isPrivateRef(e.documentRef))) return 'missing';
  if (!rec.reviewedBy || !rec.reviewedAt) return 'missing';
  if (EXPIRY_REQUIRED.has(name) && !rec.expiresAt) return 'missing';
  if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= now.getTime()) return 'expired';
  return 'ok';
}

/** Returns what is missing/expired so the admin screen can show it, plus canSell. */
function evaluateApproval(approval = {}, { now = new Date(), warnDays = 30 } = {}) {
  const out = { missing: [], expired: [], rejected: [], expiringSoon: [] };
  for (const name of DIMENSIONS) {
    const rec = approval.dimensions?.[name];
    const result = checkDimension(name, rec, now);
    if (result !== 'ok') out[result === 'missing' ? 'missing' : result].push(name);
    else if (rec.expiresAt && new Date(rec.expiresAt).getTime() - now.getTime() < warnDays * DAY)
      out.expiringSoon.push({ dimension: name, expiresAt: new Date(rec.expiresAt).toISOString() });
  }
  let status = 'approved';
  if (approval.suspended) status = 'suspended';
  else if (out.rejected.length) status = 'rejected';
  else if (out.expired.length) status = 'lapsed';
  else if (out.missing.length) status = 'incomplete';
  return { ...out, status, canSell: status === 'approved', canDraftCatalogue: !approval.suspended };
}

/** Gate for NEW orders only. Existing accepted orders are fulfilled/refunded under their own terms. */
function assertCanAcceptNewOrder(approval, opts) {
  const result = evaluateApproval(approval, opts);
  if (!result.canSell)
    throw marketError('SELLER_NOT_APPROVED', `Seller cannot take new orders (${result.status})`, 409, result);
  return result;
}

/** Category permission: a sale needs the category explicitly listed in the approved scope. */
function categoryPermitted(approval, category) {
  return (approval.dimensions?.alcoholCategories?.scope || []).includes(category);
}

module.exports = { DIMENSIONS, evaluateApproval, assertCanAcceptNewOrder, categoryPermitted, isPrivateRef };
