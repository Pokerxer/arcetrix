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

/**
 * Tenant-facing search (2026-12-19): a SubProduct filter clause matching the
 * tenant's ACTIVE label — a label recorded for another Product (stale, relink
 * guard) does not match. OR it next to the platform-name match; only use it
 * in a query already scoped to one tenant.
 */
function tenantLabelSearchClause(regex) {
  return {
    tenantLabel: regex,
    $or: [{ tenantLabelProduct: null }, { $expr: { $eq: ['$tenantLabelProduct', '$product'] } }],
  };
}

/**
 * Aggregation expression for the tenant-facing name of a SubProduct whose
 * `product` field has been looked up + unwound (mirrors activeTenantLabel):
 * the trimmed label when it is non-empty and not stale, else product.name.
 */
const TENANT_PRODUCT_NAME_EXPR = {
  $let: {
    vars: {
      label: {
        $cond: [{ $eq: [{ $type: '$tenantLabel' }, 'string'] }, { $trim: { input: '$tenantLabel' } }, ''],
      },
    },
    in: {
      $cond: [
        {
          $and: [
            { $ne: ['$$label', ''] },
            {
              $or: [
                { $eq: [{ $ifNull: ['$tenantLabelProduct', null] }, null] },
                { $eq: ['$tenantLabelProduct', '$product._id'] },
              ],
            },
          ],
        },
        '$$label',
        '$product.name',
      ],
    },
  },
};

/** The order-line populate the tenant read paths need for tenantItemName. */
const TENANT_LABEL_SUBPRODUCT_FIELDS = 'tenantLabel tenantLabelProduct product';

module.exports = {
  isTenantLabelStale,
  activeTenantLabel,
  withTenantProductName,
  tenantItemName,
  tenantLabelSearchClause,
  TENANT_PRODUCT_NAME_EXPR,
  TENANT_LABEL_SUBPRODUCT_FIELDS,
};
