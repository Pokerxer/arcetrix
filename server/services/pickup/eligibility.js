'use strict';
// Inspect & Pay at Pickup — eligibility engine.
// Pure core (evaluateVariant/resolveShelf) + thin DB loaders (POS price, stock).
//
// Reason codes (exact, contract §1): vendor_off, branch_off, not_approved,
// paused, shelf_unverified, above_shelf, margin_below_min, promotion_mismatch,
// insufficient_stock. Anything missing or unknown → ineligible (fail closed).
//
// Shelf price sources (04 §2.3):
//  1. live POS price for that shop — computePOSPricing() (services/posPricing.js
//     → retailPriceBasis: size.sellingPrice → sp.basePriceBeforePricelist →
//     sp.baseSellingPrice). Used only for packQty 1 at a 'retail'-mode shop;
//     a wholesale-mode till or a multi-pack has no comparable live price.
//  2/3. manual record on PickupVariant.shelf (pos_record | field_check |
//     vendor_list). Valid for shelfFreshDays from verifiedAt, and dies at
//     promoEndsAt. vendor_list never verifies a price on its own.
//  A valid manual price that disagrees with the live POS price = conflict →
//  shelf_unverified. A manual promo (promoMinor < base, not ended) lowers the
//  comparable shelf.
const { normaliseAgreement, priceLine } = require('./pricing');

const REASONS = Object.freeze([
  'vendor_off', 'branch_off', 'not_approved', 'paused', 'shelf_unverified',
  'above_shelf', 'margin_below_min', 'promotion_mismatch', 'insufficient_stock',
]);
const DAY_MS = 24 * 60 * 60 * 1000;

function manualShelfValid(manual, config, now) {
  if (!manual || !Number.isSafeInteger(manual.priceMinor) || manual.priceMinor <= 0) return false;
  if (!manual.verifiedAt || !manual.source) return false;
  const verifiedAt = new Date(manual.verifiedAt).getTime();
  if (!Number.isFinite(verifiedAt) || verifiedAt > now.getTime()) return false;
  if (now.getTime() - verifiedAt >= config.shelfFreshDays * DAY_MS) return false;
  if (manual.promoEndsAt && new Date(manual.promoEndsAt).getTime() <= now.getTime()) return false;
  return true;
}

/** → { verified, baseMinor, promoMinor, source, verifiedAt, conflict } */
function resolveShelf({ posPriceMinor = null, manual = null, config, now = new Date() }) {
  const pos = Number.isSafeInteger(posPriceMinor) && posPriceMinor > 0 ? posPriceMinor : null;
  const valid = manualShelfValid(manual, config, now);
  const promoFrom = (base) => (valid && Number.isSafeInteger(manual.promoMinor) && manual.promoMinor > 0 && manual.promoMinor < base
    ? manual.promoMinor : null);
  if (pos !== null) {
    if (valid && manual.priceMinor !== pos) {
      return { verified: false, baseMinor: null, promoMinor: null, source: null, verifiedAt: null, conflict: true };
    }
    return { verified: true, baseMinor: pos, promoMinor: promoFrom(pos), source: 'pos_live', verifiedAt: now, conflict: false };
  }
  if (valid && manual.source !== 'vendor_list') {
    return { verified: true, baseMinor: manual.priceMinor, promoMinor: promoFrom(manual.priceMinor), source: manual.source, verifiedAt: new Date(manual.verifiedAt), conflict: false };
  }
  return { verified: false, baseMinor: null, promoMinor: null, source: null, verifiedAt: null, conflict: false };
}

function usableAgreement(agreement, { requireAcceptance = true } = {}) {
  if (!agreement || !agreement.model) return null;
  if (requireAcceptance && !agreement.vendorAcceptedAt) return null;
  try { return normaliseAgreement(agreement); } catch { return null; }
}

/**
 * Pure evaluation of one branch × variant × pack.
 * @param {object} p
 * @param {boolean} p.vendorEnabled
 * @param {boolean} p.branchOn
 * @param {object|null} p.variant        PickupVariant (lean) or null
 * @param {number|null} p.posPriceMinor  live POS price for this shop (kobo) or null
 * @param {number} p.stockPacks          available packs at the branch warehouse
 * @param {number} [p.quantity=1]
 * @param {object} p.config              merged PickupConfig
 * @param {Date}   [p.now]
 * @param {object} [p.agreementOverride] candidate terms (pricing preview); acceptance assumed
 * @param {boolean} [p.ignoreGates]      skip vendor_off/branch_off (branch readiness check)
 * @param {number|null} [p.pinnedUnitPriceMinor]  confirmed reservation price (part 2)
 */
function evaluateVariant(p) {
  const { variant = null, config, quantity = 1, now = new Date() } = p;
  const reasons = [];
  if (!p.ignoreGates) {
    if (!p.vendorEnabled) reasons.push('vendor_off');
    if (!p.branchOn) reasons.push('branch_off');
  }
  const approval = variant?.approval || 'not_approved';
  const agreement = p.agreementOverride
    ? usableAgreement(p.agreementOverride, { requireAcceptance: false })
    : usableAgreement(variant?.agreement);
  if (approval === 'paused') reasons.push('paused');
  else if (approval !== 'approved' || !agreement) reasons.push('not_approved');

  const shelf = resolveShelf({ posPriceMinor: p.posPriceMinor, manual: variant?.shelf, config, now });
  let pricing = null;
  if (!shelf.verified) reasons.push('shelf_unverified');
  else if (agreement) {
    pricing = priceLine({
      agreement,
      shelf: { baseMinor: shelf.baseMinor, promoMinor: shelf.promoMinor },
      quantity,
      config,
      pinnedUnitPriceMinor: p.pinnedUnitPriceMinor ?? null,
    });
    for (const r of pricing.reasons) if (!reasons.includes(r)) reasons.push(r);
  }
  const stockPacks = Number.isFinite(p.stockPacks) ? p.stockPacks : 0;
  if (stockPacks < quantity) reasons.push('insufficient_stock');
  const ordered = REASONS.filter((r) => reasons.includes(r));
  return { eligible: ordered.length === 0, reasons: ordered, shelf, pricing, agreement };
}

// ── DB loaders ────────────────────────────────────────────────────────────────

/** Live POS price (kobo) for one shop, or null when not comparable. */
function posPriceMinorFor({ tenant, shop, subProduct, size, packQty }) {
  if (packQty !== 1 || !shop || shop.mode === 'wholesale' || !subProduct || !size) return null;
  const { computePOSPricing } = require('../posPricing');
  const { sellingPrice } = computePOSPricing(subProduct, size, tenant);
  const minor = Math.round(Number(sellingPrice) * 100);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Map `${subProductId}:${sizeId}` → available units (current − reserved) in one warehouse. */
async function loadStockUnits({ tenantId, warehouseId, subProductIds, sizeIds }) {
  const map = new Map();
  if (!warehouseId || !subProductIds.length) return map;
  const WarehouseStock = require('../../models/WarehouseStock');
  const rows = await WarehouseStock.find({
    tenant: tenantId,
    warehouse: warehouseId,
    subProduct: { $in: subProductIds },
    size: { $in: sizeIds },
  }).select('subProduct size currentQuantity reservedQuantity').lean();
  for (const row of rows) {
    const key = `${row.subProduct}:${row.size}`;
    const units = Math.max(0, (Number(row.currentQuantity) || 0) - (Number(row.reservedQuantity) || 0));
    map.set(key, (map.get(key) || 0) + units);
  }
  return map;
}

const stockPacksFrom = (units, packQty) => Math.floor((Number(units) || 0) / packQty);

module.exports = {
  REASONS,
  manualShelfValid,
  resolveShelf,
  usableAgreement,
  evaluateVariant,
  posPriceMinorFor,
  loadStockUnits,
  stockPacksFrom,
};
