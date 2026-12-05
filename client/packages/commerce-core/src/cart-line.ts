/**
 * The single place the storefront turns a product into the identifiers a cart
 * line needs: which SubProduct, which Size, which Tenant.
 *
 * Why this module exists: `POST /api/cart/validate` resolves every line with
 * `Size.findOne({ _id: sizeId, subproduct: subProductId })` and reports the
 * line as `unavailable` when that misses — which /cart and ModalCart render as
 * a red **"Out of Stock"** badge. Call sites that sent a real `subProductId`
 * next to a blank `sizeId` therefore made fully-stocked products read as sold
 * out. Others sent neither id, so validation skipped the line entirely and the
 * shopper only discovered the problem at checkout.
 *
 * The invariant both failures broke: **a cart line carries either both ids,
 * taken from the same `availableAt` entry, or neither.** That is what this
 * function guarantees.
 *
 * Shape note: on every /api/products* response `availableAt[n]._id` is the
 * SubProduct _id (product.service.js maps `_id: subProduct._id`), `sizes[n]._id`
 * is the Size _id, and `tenant._id` is the Tenant _id. The `fields=card`
 * projection keeps all three.
 */

/**
 * The standard/default size among `sizes`, mirroring `pickDefaultSizeFrom` in
 * ./default-variant: an in-stock `isDefault` row, else the in-stock row closest
 * to the median volume (ties → the lower volume), else the first row.
 *
 * Deliberately a copy of `pickDefaultSizeFrom` in ./default-variant rather than
 * an import: that module is loaded by plain `node --experimental-strip-types`
 * from the server-rendered product page, and an extensionless import of it
 * cannot be resolved there. `cart-line.test.mjs` asserts the two stay in step.
 * (Previously a plain "first in-stock" copy — quick-add from a card then put
 * the largest listed bottle in the cart while the card advertised the cheapest.)
 */
const standardSize = <T extends { stock?: number; isDefault?: boolean; volumeMl?: number | null; volume?: number | null; size?: string | null }>(sizes: T[]): T | null => {
  if (!sizes.length) return null;
  const purchasable = sizes.filter((s) => (s?.stock ?? 0) > 0);
  const pool = purchasable.length ? purchasable : sizes;
  const flagged = pool.find((s) => s?.isDefault);
  if (flagged) return flagged;
  const parseLabel = (label?: string | null): number | null => {
    const match = label ? /([\d.]+)\s*(ml|cl|l\b|ltr|litre|liter)/i.exec(String(label)) : null;
    if (!match) return null;
    const value = Number.parseFloat(match[1]);
    if (!Number.isFinite(value) || value <= 0) return null;
    const unit = match[2].toLowerCase();
    return unit === 'cl' ? value * 10 : unit === 'ml' ? value : value * 1000;
  };
  const withVolume = pool
    .map((s) => ({ s, ml: (typeof s.volumeMl === 'number' && s.volumeMl > 0 ? s.volumeMl : null) ?? (typeof s.volume === 'number' && s.volume > 0 ? s.volume : null) ?? parseLabel(s.size) }))
    .filter((row): row is { s: T; ml: number } => row.ml !== null);
  if (!withVolume.length) return pool[0];
  const sorted = withVolume.map((row) => row.ml).sort((a, b) => a - b);
  const mid = Math.floor((sorted.length - 1) / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid] + sorted[mid + 1]) / 2;
  let best = withVolume[0];
  for (const row of withVolume) {
    const gap = Math.abs(row.ml - median);
    const bestGap = Math.abs(best.ml - median);
    if (gap < bestGap || (gap === bestGap && row.ml < best.ml)) best = row;
  }
  return best.s;
};

export interface CartLine {
  subProductId: string;
  sizeId: string;
  tenantId: string;
  vendorName: string;
  size: string;
  price?: number;
}

export interface ResolveCartLineOptions {
  /** Tenant _id the shopper picked in a vendor switcher, if any. */
  vendorId?: string | null;
  /** Size label ("70cl") the shopper picked, if any. */
  size?: string | null;
}

/**
 * Resolve the cart-line identifiers for `product`.
 *
 * Vendor choice: the requested `vendorId`, else the first vendor stocking the
 * requested `size`, else the first vendor. Size choice: the requested label
 * within that vendor, else the standard/default size (`pickDefaultSizeFrom`, the
 * same rule the product page uses to pick its default variant).
 *
 * Returns `null` — never a partial line — when the product has no vendors or
 * the chosen vendor/size is missing an `_id`. Callers should then add the item
 * with no ids rather than with half of them.
 */
export function resolveCartLine(
  product: any,
  options: ResolveCartLineOptions = {},
): CartLine | null {
  const vendors: any[] = Array.isArray(product?.availableAt) ? product.availableAt : [];
  if (!vendors.length) return null;

  const { vendorId, size: wantedSize } = options;

  const vendor =
    (vendorId && vendors.find((v) => v?.tenant?._id === vendorId)) ||
    (!vendorId && !wantedSize && product.shoppingOffer && vendors.find(v => String(v._id) === product.shoppingOffer.subProductId)) ||
    (wantedSize && vendors.find((v) => v?.sizes?.some((s: any) => s?.size === wantedSize))) ||
    vendors[0];

  const sizes: any[] = Array.isArray(vendor?.sizes) ? vendor.sizes : [];
  const chosen =
    (wantedSize && sizes.find((s) => s?.size === wantedSize)) ||
    (!vendorId && !wantedSize && product.shoppingOffer && sizes.find(s => String(s._id) === product.shoppingOffer.sizeId)) || standardSize<any>(sizes);

  // Both ids or neither — a subProductId without its sizeId reads as "Out of
  // Stock" at validation, which is worse than an unvalidated line.
  if (!vendor?._id || !chosen?._id) return null;

  return {
    subProductId: String(vendor._id),
    sizeId: String(chosen._id),
    tenantId: vendor.tenant?._id ? String(vendor.tenant._id) : '',
    vendorName: vendor.tenant?.name || '',
    size: chosen.size || '',
    price: chosen.pricing?.websitePrice,
  };
}
