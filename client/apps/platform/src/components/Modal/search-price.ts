import { advertisedPriceOf, type AdvertisedProductShape } from 'commerce-core';

/**
 * The price a search-modal row advertises, with the bottle it belongs to
 * (audit 2026-12-04: search showed ₦8,200 with no size while the product page
 * opened on a 21× dearer variant).
 *
 * Price rule (server data only): the lowest purchasable variant price across
 * `availableAt` — the same number every card shows — falling back to the
 * representative offer, then the stored range floor. `sizeLabel`/`sizeId` come
 * from that cheapest size so rows can render "From ₦8,200 · 20cl" and deep-link
 * `?size=` to the product page with that bottle preselected.
 */
export function searchPrice(product: AdvertisedProductShape & {
  shoppingOffer?: { price: number } | null;
  price?: number | null;
  priceRange?: { min: number; max: number };
}) {
  const advertised = advertisedPriceOf(product);
  if (advertised.price !== null) {
    return {
      price: advertised.price,
      original: advertised.originalPrice ?? undefined,
      sizeLabel: advertised.sizeLabel,
      sizeId: advertised.sizeId,
      isFrom: advertised.isFrom,
    };
  }
  return {
    price: product.shoppingOffer?.price ?? product.price ?? product.priceRange?.min ?? 0,
    original: undefined,
    sizeLabel: null,
    sizeId: null,
    isFrom: false,
  };
}
