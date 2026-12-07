'use strict';
// Tenant-facing name of a listing (spec 2026-11-17 + relink guard 2026-12-07).
// A tenant's own label wins, unless it was written for a different Product than
// the listing now points at (duplicate merge / relink) — then it is "stale" and
// the platform name is used until the tenant keeps or drops it. A label with no
// recorded product is legacy and treated as written for the current product.
// Mirrors admin sub-product-list/filtering.ts isTenantLabelStale/activeTenantLabel.

const refId = (ref) => (ref && typeof ref === 'object' ? String(ref._id ?? '') : String(ref ?? ''));

function isTenantLabelStale(sp) {
  const label = typeof sp?.tenantLabel === 'string' ? sp.tenantLabel.trim() : '';
  if (!label || !sp.tenantLabelProduct || !sp.product) return false;
  return refId(sp.tenantLabelProduct) !== refId(sp.product);
}

function activeTenantLabel(sp) {
  if (isTenantLabelStale(sp)) return '';
  return typeof sp?.tenantLabel === 'string' ? sp.tenantLabel.trim() : '';
}

/**
 * For tenant-only surfaces (POS): returns the listing with product.name set to
 * the tenant's active label and the canonical name kept as product.platformName.
 * Never use on storefront/marketplace responses — Product.name is canonical there.
 */
function withTenantProductName(sp) {
  const label = activeTenantLabel(sp);
  if (!label || !sp.product || typeof sp.product !== 'object') return sp;
  return { ...sp, product: { ...sp.product, name: label, platformName: sp.product.name } };
}

/**
 * Tenant-facing name of a saved order line (2026-12-07). Orders keep no name
 * snapshot, so this resolves the tenant's CURRENT active label from the
 * populated `item.subproduct` (needs `tenantLabel tenantLabelProduct product`),
 * falling back to the populated product name. Tenant read paths only.
 */
function tenantItemName(item) {
  const sp = item?.subproduct;
  const platformName = (item?.product && typeof item.product === 'object' && item.product.name) || '';
  if (!sp || typeof sp !== 'object') return platformName;
  return activeTenantLabel({ ...sp, product: sp.product ?? item.product }) || platformName;
}

/** The order-line populate the tenant read paths need for tenantItemName. */
const TENANT_LABEL_SUBPRODUCT_FIELDS = 'tenantLabel tenantLabelProduct product';

module.exports = { isTenantLabelStale, activeTenantLabel, withTenantProductName, tenantItemName, TENANT_LABEL_SUBPRODUCT_FIELDS };
