// server/services/stockLevel.js
//
// ONE stock-status rule shared by /warehouses/analysis (computeStockFlags) and
// /notifications (tenantProductInsights.stock → restock plan). Agreed 2026-12-15;
// see docs/memory/stock-status-rule.md.
//
//   out  = nothing on hand (currentQuantity ≤ 0). Reserved stock is still stock.
//   low  = available (on hand − reserved, never below 0) ≤ effective minimum.
//   in   = everything else.
//
// Effective minimum, first that applies:
//   1. fresh automatic minimum (restock/minimum freshMinimum)
//   2. the stock line's own minStockLevel, when > 0
//   3. the product (SubProduct / Size) lowStockThreshold, when set (0 is valid)
//   4. the tenant's warehouseSettings.lowStockThreshold
//   5. 10
const { freshMinimum } = require('./restock/minimum');

const DEFAULT_MINIMUM = 10;
const known = (v) => typeof v === 'number' && Number.isFinite(v);

/** The minimum without the automatic policy (what the tenant configured). */
function configuredMinimum({ minStockLevel, productThreshold } = {}, settings = {}) {
  if (known(minStockLevel) && minStockLevel > 0) return { units: minStockLevel, source: 'line' };
  if (known(productThreshold) && productThreshold >= 0) return { units: productThreshold, source: 'product' };
  if (known(settings?.lowStockThreshold) && settings.lowStockThreshold >= 0)
    return { units: settings.lowStockThreshold, source: 'tenant' };
  return { units: DEFAULT_MINIMUM, source: 'default' };
}

/** The minimum stock is compared against: fresh automatic first, then configured. */
function effectiveMinimum(row = {}, settings = {}, now = new Date()) {
  const auto = freshMinimum(row.automaticMinimum, now);
  if (known(auto?.units)) return { units: auto.units, source: 'automatic' };
  return configuredMinimum(row, settings);
}

/**
 * 'out_of_stock' | 'low_stock' | 'in_stock', or null when on-hand is unknown.
 * `reserved` missing counts as 0.
 */
function stockLevel(onHand, reserved, minimum) {
  if (!known(onHand)) return null;
  if (onHand <= 0) return 'out_of_stock';
  const available = Math.max(0, onHand - (known(reserved) ? reserved : 0));
  return available <= minimum ? 'low_stock' : 'in_stock';
}

module.exports = { DEFAULT_MINIMUM, configuredMinimum, effectiveMinimum, stockLevel };
