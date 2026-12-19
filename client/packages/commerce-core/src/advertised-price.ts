/**
 * The price a listing/ad surface advertises for a product, and the bottle it
 * belongs to.
 *
 * Audit 2026-12-04 ("Jameson Original — inconsistent price presentation"):
 * search/ad surfaces showed ₦8,200 with no bottle size beside it, while the
 * product page opened on the 450cl jeroboam at ₦172,000. Two rules fix that
 * pair of surfaces together:
 *
 *   - Advertised price (this module): the LOWEST purchasable variant price,
 *     shown as "From ₦8,200 · 20cl" when variants differ in price, and with a
 *     size qualifier even when they don't ("₦26,000 · 70cl"). Pricing always
 *     comes from the server payload (`availableAt[].sizes[].pricing`) — never
 *     hard-coded.
 *   - Page default (./default-variant): the standard/median bottle. The two
 *     connect through the `sizeId` deep link: a card showing "From ₦8,200 ·
 *     20cl" links to /product/slug?size=<20cl id>, which preselects 20cl, so
 *     the shopper lands on exactly the price they clicked.
 *
 * Every advertised-price surface imports `advertisedPriceOf` instead of
 * re-deriving its own "min price" — that is what let the Jameson card, the
 * search modal and the PDP disagree in the first place.
 */

import { pickDefaultSizeFrom } from './default-variant.ts';

export interface AdvertisedSizeShape {
  _id?: string | null;
  size?: string | null;
  stock?: number | null;
  availableStock?: number | null;
  availability?: string | null;
  inStock?: boolean | null;
  isDefault?: boolean | null;
  pricing?: {
    websitePrice?: number | null;
    originalWebsitePrice?: number | null;
    currencySymbol?: string | null;
    currency?: string | null;
  } | null;
}

export interface AdvertisedProductShape {
  availableAt?: Array<{ sizes?: Array<AdvertisedSizeShape | null | undefined> | null } | null> | null;
  shoppingOffer?: { sizeId?: string | null } | null;
}

export interface AdvertisedOffer {
  /** Lowest purchasable variant price, or null when the payload has no price. */
  price: number | null;
  /** Pre-discount price of the advertised size, when the server marked one. */
  originalPrice: number | null;
  /** Human label of the advertised bottle, e.g. "20cl". */
  sizeLabel: string | null;
  /** Size _id for the `?size=` deep link, when the payload carries one. */
  sizeId: string | null;
  /** True → render "From ₦X · <size>" because variants differ in price. */
  isFrom: boolean;
  currencySymbol: string;
  /** ISO code of `price` (the retailer's currency), when the payload carries one. */
  currency?: string;
}

const purchasable = (size: AdvertisedSizeShape): boolean =>
  ((size.availableStock ?? size.stock) ?? 0) > 0 && size.availability !== 'out_of_stock' && size.inStock !== false;

const priceOf = (size: AdvertisedSizeShape): number => size.pricing?.websitePrice ?? 0;

/**
 * Resolve the advertised offer for `product` off its `availableAt` vendors.
 * Falls back to every listed size when nothing is purchasable (the card then
 * renders its own out-of-stock state). Returns `price: null` when the payload
 * carries no usable price at all — callers render nothing rather than ₦0.
 */
export function advertisedPriceOf(product: AdvertisedProductShape | null | undefined): AdvertisedOffer {
  const sizes = (product?.availableAt ?? []).flatMap((vendor) => vendor?.sizes ?? [])
    .filter((s): s is AdvertisedSizeShape => !!s && Number.isFinite(priceOf(s)) && priceOf(s) > 0);

  const purchasableSizes = sizes.filter(purchasable);
  const pool = purchasableSizes.length ? purchasableSizes : sizes;

  let lowest: AdvertisedSizeShape | null = null;
  for (const size of pool) {
    if (!lowest || priceOf(size) < priceOf(lowest)) lowest = size;
  }

  if (!lowest) {
    return { price: null, originalPrice: null, sizeLabel: null, sizeId: null, isFrom: false, currencySymbol: '₦' };
  }

  const isFrom = new Set(pool.map(priceOf)).size > 1;
  const representativeId = product?.shoppingOffer?.sizeId;
  const representative = representativeId && purchasableSizes.find((size) => String(size._id) === representativeId);
  // Match the page's representative bottle at a single price. Without one,
  // use the standard bottle and keep all price fields tied to that same row.
  const chosen = isFrom ? lowest : (representative || pickDefaultSizeFrom(pool) || lowest);
  const price = priceOf(chosen);
  const original = chosen.pricing?.originalWebsitePrice ?? null;

  return {
    price,
    originalPrice: original !== null && original > price ? original : null,
    sizeLabel: chosen.size || null,
    sizeId: chosen._id ? String(chosen._id) : null,
    isFrom,
    currencySymbol: chosen.pricing?.currencySymbol || '₦',
    ...(chosen.pricing?.currency ? { currency: chosen.pricing.currency } : {}),
  };
}
