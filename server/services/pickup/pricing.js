'use strict';
// Inspect & Pay at Pickup — pure pricing maths (design 04 §1–§2).
// Integer kobo in, integer kobo out. No I/O. Every function is deterministic.
//
//   S  = verified shelf price per unit (base) ; S_promo = active walk-in promo
//   P  = pickup unit price, always P <= effective shelf (never undercut, equal allowed)
//   L  = P × q ; V = vendor payout ; C = DH commission/margin ; L = V + C exactly
//   F  = fee estimate (rounds UP, capped) ; N = C − F
//
// Hard-ineligible: the agreed terms need a price above the shelf to pay the
// vendor (payout > price). Reason 'above_shelf' when even the regular shelf
// cannot cover it, 'promotion_mismatch' when only the active promo breaks it.
const { commissionRate } = require('../../utils/revenueAgreement');

const MODELS = Object.freeze(['commission_pct', 'commission_fixed', 'trade_markup']);
const HUNDRED_NAIRA = 10000; // kobo

class PickupPricingError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'PickupPricingError';
    this.statusCode = 400;
    this.code = 'INVALID_PRICING';
    this.field = field;
  }
}

const isKobo = (v) => Number.isSafeInteger(v) && v >= 0;
const positiveKobo = (v) => Number.isSafeInteger(v) && v > 0;

// Percent with at most 2 decimals → integer basis points (7.5 → 750).
function pctToBps(pct, field = 'ratePct', { max = 100, allowZero = true } = {}) {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) throw new PickupPricingError(`${field} must be a number`, field);
  const bps = Math.round(pct * 100);
  if (Math.abs(bps - pct * 100) > 1e-6) throw new PickupPricingError(`${field} allows at most 2 decimal places`, field);
  if (bps < 0 || bps >= max * 100 || (!allowZero && bps === 0)) throw new PickupPricingError(`${field} is out of range`, field);
  return bps;
}

// Ceil to the next whole ₦100 (kobo in, kobo out).
function ceilToHundredNaira(minor) {
  if (!isKobo(minor)) throw new PickupPricingError('Amount must be whole kobo');
  return Math.ceil(minor / HUNDRED_NAIRA) * HUNDRED_NAIRA;
}

// Conservative fee estimate on a charge: ceil(total × bps / 10000), capped.
function feeEstimate(totalMinor, { feeEstimateBps, feeEstimateCapMinor }) {
  if (!isKobo(totalMinor)) throw new PickupPricingError('Total must be whole kobo');
  const raw = (BigInt(totalMinor) * BigInt(feeEstimateBps) + 9999n) / 10000n;
  return Math.min(Number(raw), feeEstimateCapMinor);
}

/**
 * Validate + normalise an agreement. Throws PickupPricingError on bad input.
 * trade_markup takes EITHER ratePct (markup %) OR markupMinor (₦ per unit).
 */
function normaliseAgreement(input = {}) {
  const { model } = input;
  if (!MODELS.includes(model)) throw new PickupPricingError('model must be commission_pct, commission_fixed or trade_markup', 'model');
  if (model === 'commission_pct') {
    try { commissionRate(input.ratePct); } catch { throw new PickupPricingError('ratePct must be from 0 to below 100', 'ratePct'); }
    pctToBps(input.ratePct, 'ratePct', { allowZero: false });
    return { model, ratePct: input.ratePct, fixedMinor: null, tradeMinor: null, markupMinor: null };
  }
  if (model === 'commission_fixed') {
    if (!positiveKobo(input.fixedMinor)) throw new PickupPricingError('fixedMinor must be a positive whole kobo amount', 'fixedMinor');
    return { model, ratePct: null, fixedMinor: input.fixedMinor, tradeMinor: null, markupMinor: null };
  }
  if (!positiveKobo(input.tradeMinor)) throw new PickupPricingError('tradeMinor must be a positive whole kobo amount', 'tradeMinor');
  const hasRate = input.ratePct !== undefined && input.ratePct !== null;
  const hasMarkup = input.markupMinor !== undefined && input.markupMinor !== null;
  if (hasRate === hasMarkup) throw new PickupPricingError('trade_markup needs exactly one of ratePct or markupMinor', 'ratePct');
  if (hasRate) pctToBps(input.ratePct, 'ratePct', { max: 1000 });
  if (hasMarkup && !isKobo(input.markupMinor)) throw new PickupPricingError('markupMinor must be whole kobo', 'markupMinor');
  return { model, ratePct: hasRate ? input.ratePct : null, fixedMinor: null, tradeMinor: input.tradeMinor, markupMinor: hasMarkup ? input.markupMinor : null };
}

// Lowest unit price at which the terms still pay the vendor.
function requiredUnitMinor(agreement) {
  if (agreement.model === 'trade_markup') return agreement.tradeMinor; // P >= T
  if (agreement.model === 'commission_fixed') return agreement.fixedMinor + 1; // P > f
  return 0;
}

// Trade model candidate before the shelf cap: ceil100(T × (1 + m)) or ceil100(T + markup).
function tradeCandidateMinor(agreement) {
  if (agreement.markupMinor !== null && agreement.markupMinor !== undefined) {
    return ceilToHundredNaira(agreement.tradeMinor + agreement.markupMinor);
  }
  const bps = BigInt(pctToBps(agreement.ratePct, 'ratePct', { max: 1000 }));
  const scaled = BigInt(agreement.tradeMinor) * (10000n + bps); // kobo × 10000
  const step = BigInt(HUNDRED_NAIRA) * 10000n;
  return Number(((scaled + step - 1n) / step) * BigInt(HUNDRED_NAIRA));
}

/**
 * Split one line. Conservation L = V + C is exact by construction.
 * Returns { lineTotalMinor, vendorPayoutMinor, commissionMinor, covers }.
 * covers=false when the payout cannot be covered (C < 0 or V <= 0 for fixed).
 */
function splitLine(agreement, unitPriceMinor, quantity) {
  if (!isKobo(unitPriceMinor)) throw new PickupPricingError('Unit price must be whole kobo');
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new PickupPricingError('Quantity must be a whole number ≥ 1', 'quantity');
  const L = unitPriceMinor * quantity;
  let C;
  let V;
  if (agreement.model === 'commission_pct') {
    const bps = BigInt(pctToBps(agreement.ratePct));
    C = Number((BigInt(L) * bps + 5000n) / 10000n); // round half-up per line
    V = L - C;
  } else if (agreement.model === 'commission_fixed') {
    C = agreement.fixedMinor * quantity;
    V = L - C;
  } else {
    V = agreement.tradeMinor * quantity;
    C = L - V;
  }
  const covers = agreement.model === 'commission_fixed' ? C < L : V <= L;
  return { lineTotalMinor: L, vendorPayoutMinor: V, commissionMinor: C, covers };
}

/**
 * Price one line against a verified shelf.
 * @param {object} p
 * @param {object} p.agreement   normalised agreement
 * @param {{baseMinor:number, promoMinor?:number|null}} p.shelf  verified shelf (promo only if active and < base)
 * @param {number} [p.quantity=1]
 * @param {object} p.config      { minMarginMinor, feeEstimateBps, feeEstimateCapMinor }
 * @param {number|null} [p.pinnedUnitPriceMinor]  a confirmed reservation price (part 2 recheck); never raised
 * @param {number|null} [p.feeOverrideMinor]  pro-rated basket fee share (basket checks)
 */
function priceLine({ agreement, shelf, quantity = 1, config, pinnedUnitPriceMinor = null, feeOverrideMinor = null }) {
  const base = shelf.baseMinor;
  if (!positiveKobo(base)) throw new PickupPricingError('Shelf price must be a positive whole kobo amount');
  const promo = isKobo(shelf.promoMinor) && shelf.promoMinor > 0 && shelf.promoMinor < base ? shelf.promoMinor : null;
  const effectiveShelf = promo ?? base;
  const reasons = [];
  let hardIneligible = false;
  let cappedByShelf = false;
  let P;

  if (pinnedUnitPriceMinor !== null && pinnedUnitPriceMinor !== undefined) {
    P = pinnedUnitPriceMinor;
    if (P > base) reasons.push('above_shelf');
    else if (promo !== null && P > promo) reasons.push('promotion_mismatch');
  } else {
    const required = requiredUnitMinor(agreement);
    if (required > base) { reasons.push('above_shelf'); hardIneligible = true; }
    else if (promo !== null && required > promo) { reasons.push('promotion_mismatch'); hardIneligible = true; }
    if (agreement.model === 'trade_markup') {
      const candidate = tradeCandidateMinor(agreement);
      cappedByShelf = candidate > effectiveShelf;
      P = Math.min(candidate, effectiveShelf);
    } else {
      P = effectiveShelf;
    }
  }

  const split = splitLine(agreement, P, quantity);
  if (!split.covers) {
    hardIneligible = true;
    if (!reasons.includes('above_shelf') && !reasons.includes('promotion_mismatch')) reasons.push('above_shelf');
  }
  const fee = feeOverrideMinor ?? feeEstimate(split.lineTotalMinor, config);
  const net = split.commissionMinor - fee;
  const minMarginMinor = config.minMarginMinor * quantity;
  if (net < minMarginMinor) reasons.push('margin_below_min');

  return {
    pickupPriceMinor: P,
    shelfPriceMinor: effectiveShelf,
    regularShelfMinor: base,
    promoShelfMinor: promo,
    quantity,
    lineTotalMinor: split.lineTotalMinor,
    vendorPayoutMinor: split.vendorPayoutMinor,
    commissionMinor: split.commissionMinor,
    feeEstimateMinor: fee,
    netMarginMinor: net,
    minMarginMinor,
    cappedByShelf,
    hardIneligible,
    reasons,
    eligible: reasons.length === 0,
  };
}

// Pro-rate an order-level fee across lines; shares round UP (conservative).
function prorateFee(feeMinor, lineTotals) {
  const total = lineTotals.reduce((a, b) => a + b, 0);
  if (!total) return lineTotals.map(() => 0);
  return lineTotals.map((l) => Number((BigInt(feeMinor) * BigInt(l) + BigInt(total) - 1n) / BigInt(total)));
}

/**
 * Line AND basket checks. lines: [{ agreement, shelf, quantity, pinnedUnitPriceMinor? }].
 * Basket: Σ lines ≤ Σ shelf × q, and ΣC − F(ΣL) ≥ minMargin × Σq.
 */
function priceBasket(lines, config) {
  if (!Array.isArray(lines) || !lines.length) throw new PickupPricingError('Basket is empty');
  const first = lines.map((l) => priceLine({ ...l, config }));
  const totalMinor = first.reduce((a, r) => a + r.lineTotalMinor, 0);
  const feeEstimateMinor = feeEstimate(totalMinor, config);
  const shares = prorateFee(feeEstimateMinor, first.map((r) => r.lineTotalMinor));
  const priced = lines.map((l, i) => priceLine({ ...l, config, feeOverrideMinor: shares[i] }));
  const vendorPayoutMinor = priced.reduce((a, r) => a + r.vendorPayoutMinor, 0);
  const commissionMinor = priced.reduce((a, r) => a + r.commissionMinor, 0);
  const shelfTotalMinor = priced.reduce((a, r) => a + r.shelfPriceMinor * r.quantity, 0);
  const units = priced.reduce((a, r) => a + r.quantity, 0);
  const netMarginMinor = commissionMinor - feeEstimateMinor;
  const minMarginMinor = config.minMarginMinor * units;
  const reasons = [];
  if (totalMinor > shelfTotalMinor) reasons.push('above_shelf');
  if (netMarginMinor < minMarginMinor) reasons.push('margin_below_min');
  const lineFailure = priced.some((r) => !r.eligible);
  return {
    lines: priced,
    totalMinor,
    shelfTotalMinor,
    vendorPayoutMinor,
    commissionMinor,
    feeEstimateMinor,
    netMarginMinor,
    minMarginMinor,
    reasons,
    eligible: !lineFailure && reasons.length === 0,
  };
}

module.exports = {
  MODELS,
  PickupPricingError,
  pctToBps,
  ceilToHundredNaira,
  feeEstimate,
  normaliseAgreement,
  requiredUnitMinor,
  tradeCandidateMinor,
  splitLine,
  priceLine,
  prorateFee,
  priceBasket,
};
