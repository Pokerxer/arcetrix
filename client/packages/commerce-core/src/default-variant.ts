/**
 * The variant a product page shows before the shopper picks one.
 *
 * The server (JSON-LD Offer, og:product meta) and the client (Product Detail
 * component) MUST agree on this. When they disagreed, the server rendered
 * `priceRange.min` — the cheapest variant, frequently out of stock — while the
 * browser showed the first in-stock variant, so Google and Merchant Center read
 * a price and availability no real visitor ever saw. This module is the single
 * definition of "the default variant"; both sides import it.
 *
 * 2026-12-04 — the default is now the STANDARD retail bottle, not "the first
 * row the SubProduct happens to list". "Jameson Original" listed 20cl /
 * 70cl / 450cl with 450cl first, so the page opened on a ₦172,000 jeroboam
 * while ads pointed at ₦8,200 — a 21× surprise. The generic rule, in order:
 *   1. an explicit `isDefault` size-variant flag (in stock), else
 *   2. the in-stock size closest to the MEDIAN volume (ties → the lower
 *      volume), which lands on the mid/standard bottle and never on the
 *      largest or most expensive one.
 * See docs/memory/advertised-price-consistency.md.
 */

import { sizeVolumeMl } from './size-volume.ts';

export interface PickableSize {
  stock?: number | null;
  availableStock?: number | null;
  availability?: string | null;
  inStock?: boolean | null;
  minOrderQuantity?: number;
  maxOrderQuantity?: number;
  isDefault?: boolean | null;
  volumeMl?: number | null;
  volume?: number | null;
  size?: string | null;
  displayName?: string | null;
}

function purchasableStock(size: PickableSize | null | undefined): number {
  if (!size) return 0;
  const stock = size.availableStock ?? size.stock ?? 0;
  const { minOrderQuantity = 1, maxOrderQuantity = Infinity } = size;
  const minimum = Number.isFinite(minOrderQuantity) ? Math.max(1, Math.ceil(minOrderQuantity)) : 1;
  const cap = Number.isFinite(maxOrderQuantity) ? maxOrderQuantity : Infinity;
  return size.availability !== 'out_of_stock' && size.inStock !== false &&
    Number.isFinite(stock) && Math.min(stock, cap) >= minimum ? stock : 0;
}

/**
 * The standard/default size among `sizes`: an in-stock `isDefault` row when one
 * is flagged, else the in-stock row closest to the median volume (ties → the
 * lower volume). If nothing is in stock, the same ranking supplies a display
 * fallback.
 */
export function pickDefaultSizeFrom<T extends PickableSize>(
  sizes: T[] | undefined | null,
): T | null {
  if (!sizes?.length) return null;
  const purchasable = sizes.filter((size) => purchasableStock(size) > 0);
  const pool = purchasable.length ? purchasable : sizes;

  const flagged = pool.find((s) => s?.isDefault);
  if (flagged) return flagged;

  // Median-volume rule. Only rows with a usable volume participate; when none
  // carry one (packs, servings), fall through to the first row.
  const withVolume = pool
    .map((s) => ({ s, ml: sizeVolumeMl(s) }))
    .filter((row): row is { s: T; ml: number } => row.ml !== null);
  if (withVolume.length === 0) return pool[0];

  const sorted = withVolume.map((row) => row.ml).sort((a, b) => a - b);
  const mid = Math.floor((sorted.length - 1) / 2);
  const median = sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid] + sorted[mid + 1]) / 2;

  let best = withVolume[0];
  for (const row of withVolume) {
    const bestGap = Math.abs(best.ml - median);
    const gap = Math.abs(row.ml - median);
    if (gap < bestGap || (gap === bestGap && row.ml < best.ml)) best = row;
  }
  return best.s;
}

export interface DefaultVariant {
  size?: string;
  stock: number;
  price?: number;
  originalPrice?: number;
  currencySymbol?: string;
}

/**
 * Resolve the default variant off a raw product document, mirroring the Detail
 * component: the first vendor in `availableAt`, then `pickDefaultSizeFrom`.
 * Returns null for products with no vendor sizes (callers then fall back to
 * `priceRange`).
 */
export function pickDefaultVariant(product: RepresentativeProduct | null | undefined): DefaultVariant | null {
  if (product?.shoppingOffer) {
    const representative = resolveRepresentativeVariant(product);
    if (representative) return representative;
  }
  const vendor = product?.availableAt?.[0];
  const chosen = pickDefaultSizeFrom(vendor?.sizes);
  if (!chosen) return null;
  return {
    size: chosen.size,
    stock: purchasableStock(chosen),
    price: chosen.pricing?.websitePrice,
    originalPrice: chosen.pricing?.originalWebsitePrice,
    currencySymbol: chosen.pricing?.currencySymbol,
  };
}

/**
 * Whether the page will render as in stock — the single rule behind the
 * `product:availability` meta tag and the JSON-LD Offer's `availability`.
 *
 * Mirrors the Detail component exactly, which derives its visible
 * stock badge from the selected size's availability and order limits. A
 * product with no vendor sizes shows "Out of Stock" in both places.
 *
 * This replaced `p.availability !== "out_of_stock" && p.status !== "out_of_stock"`,
 * which never once evaluated false: `availability` is an object
 * (`{ status, stockLevel, ... }`), so comparing it to a string is always true,
 * and `status` carries the moderation state ("approved"), not stock. Every
 * variant-less product therefore advertised `in stock` to Google and Merchant
 * Center while the page itself said the opposite.
 */
export function isDefaultVariantInStock(product: RepresentativeProduct | null | undefined): boolean {
  return (pickDefaultVariant(product)?.stock ?? 0) > 0;
}

interface RepresentativeSize extends PickableSize {
  _id?: string;
  size?: string;
  pricing?: { websitePrice?: number; originalWebsitePrice?: number; currencySymbol?: string };
}

export interface RepresentativeProduct {
  shoppingOffer?: { subProductId: string; sizeId: string } | null;
  availableAt?: Array<{ _id?: string; tenant?: { _id?: string }; sizes?: RepresentativeSize[] }>;
}
export function resolveRepresentativeVariant(product: RepresentativeProduct): (DefaultVariant & {
  subProductId?: string; sizeId?: string; tenantId?: string;
}) | null {
  const offers = product.availableAt || [];
  const explicit = offers.find(offer => String(offer._id) === product.shoppingOffer?.subProductId);
  const offer = explicit || offers.find(row => row.sizes?.some(size => purchasableStock(size) > 0)) || offers[0];
  const representativeSize = explicit?.sizes?.find(row =>
    String(row._id) === product.shoppingOffer?.sizeId && purchasableStock(row) > 0,
  );
  const size = representativeSize ?? pickDefaultSizeFrom(offer?.sizes);
  if (!offer || !size) return null;
  return { subProductId: offer._id, sizeId: size._id, tenantId: offer.tenant?._id,
    size: size.size, stock: purchasableStock(size), price: size.pricing?.websitePrice,
    originalPrice: size.pricing?.originalWebsitePrice, currencySymbol: size.pricing?.currencySymbol };
}
