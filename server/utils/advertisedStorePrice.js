// utils/advertisedStorePrice.js
//
// Advertised-price rules (audit 2026-12-04, see
// docs/memory/advertised-price-consistency.md) for public storefront product
// cards that project the full per-size pricing away before the client sees it
// (GET /api/stores/:slug → toStoreProduct). The client cannot recompute the
// advertised bottle from min/max alone, so the controller stamps it here.
//
// This is a deliberate CommonJS copy of the client rule in
// `client/packages/commerce-core/src/advertised-price.ts` (`advertisedPriceOf`)
// — same shape of rule as the copies in `cart-line.ts` and
// `marketplaceProximity.js`, and must stay in step with them:
//
//   1. The advertised price is the LOWEST purchasable variant price
//      (stock > 0, not `out_of_stock`), falling back to every listed price when
//      nothing reports stock (the card then renders its own availability).
//   2. `isFrom` is true when the purchasable variants differ in price — the
//      card renders "From ₦8,200 · 20cl"; a single price renders "₦X · <size>".
//   3. The price and the bottle are computed from the SAME payload that
//      produced `priceRange`, so a card can never label one size's price with
//      another size's number.
//
// Public payload only: ids, labels and platform retail prices. Never cost data,
// never tenant-internal pricing.

/** A size is purchasable when it holds stock and is not marked sold out. */
function purchasableSize(size) {
  return !!size &&
    size.availability !== 'out_of_stock' &&
    ((size.availableStock ?? size.stock) ?? 0) > 0;
}

/**
 * Resolve the advertised offer for one searchProducts product payload.
 * Returns `{ sizeId, sizeLabel, isFrom, price, originalPrice }` or `null`
 * when the payload carries no usable price at all.
 */
function advertisedPriceForProduct(product) {
  const sizes = (Array.isArray(product?.availableAt) ? product.availableAt : [])
    .flatMap((vendor) => (Array.isArray(vendor?.sizes) ? vendor.sizes : []))
    .filter((size) => typeof size?.pricing?.websitePrice === 'number' && size.pricing.websitePrice > 0);

  if (!sizes.length) return null;

  const purchasableSizes = sizes.filter(purchasableSize);
  const pool = purchasableSizes.length ? purchasableSizes : sizes;

  let lowest = null;
  for (const size of pool) {
    if (!lowest || size.pricing.websitePrice < lowest.pricing.websitePrice) lowest = size;
  }

  const price = lowest.pricing.websitePrice;
  const original = lowest.pricing.originalWebsitePrice;
  return {
    sizeId: lowest._id ? String(lowest._id) : null,
    sizeLabel: lowest.size || lowest.displayName || null,
    isFrom: new Set(pool.map((size) => size.pricing.websitePrice)).size > 1,
    price,
    // Only a genuine pre-discount price travels; otherwise null.
    originalPrice: typeof original === 'number' && original > price ? original : null,
  };
}

module.exports = { advertisedPriceForProduct, purchasableSize };
