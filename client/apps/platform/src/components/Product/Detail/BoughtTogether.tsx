// client/apps/platform/src/components/Product/Detail/BoughtTogether.tsx
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { gtagEvent, viewItemListEvent, type GTagItem } from '@/lib/gtag';
import { useCart } from '@/context/CartContext';
import { useModalCartContext } from '@/context/ModalCartContext';
import { fireSponsoredClick, useMerchandising, type MerchandisingProduct } from '@/components/Merchandising/useMerchandising';
import SponsoredBadge from '@/components/Merchandising/SponsoredBadge';
import { advertisedPriceOf, resolveCartLine, formatNaira } from 'commerce-core';
import type { ProductType } from '@/types/product.types';

/** The PDP's currently selected variant, handed down by Detail/index.tsx. */
export interface PdpSelectedSize {
  size?: string;
  sizeId?: string;
  subProductId?: string;
  tenantId?: string;
  vendorName?: string;
  /** Retail price of the selected bottle — the cart line's price source. */
  price?: number;
  /** Human label, e.g. "70cl". */
  label?: string;
}

interface BoughtTogetherProps {
  product: ProductType;
  selectedSize?: PdpSelectedSize | null;
}

/** null when the offer cannot name a purchasable variant — exclude the card. */
export const bundleOfferOf = (item: MerchandisingProduct) => {
  const offer = item.purchasableOffer;
  if (!offer?.subProductId || !offer.sizeId) return null;
  return offer;
};

/** null when the offer exists but carries no retail price (unpriced offer). */
export const bundleOfferPrice = (item: MerchandisingProduct): number | null => {
  const offer = bundleOfferOf(item);
  return offer && typeof offer.price === 'number' && offer.price > 0 ? offer.price : null;
};

/** null when any component price is unknown — never show a wrong total. */
export const sumBundlePrice = (
  base: number | null,
  selected: MerchandisingProduct[]
): number | null => {
  if (base === null) return null;
  let total = base;
  for (const item of selected) {
    const price = bundleOfferPrice(item);
    if (price === null) return null;
    total += price;
  }
  return total;
};

/**
 * "Complete the purchase" bundle: the page product's EXACT selected bottle
 * (always in) plus up to 2 purchasable complements from the bought-together
 * tier, one add-to-cart CTA. Hides when no purchasable complement exists
 * (spec §error handling).
 */
const BoughtTogether: React.FC<BoughtTogetherProps> = ({ product, selectedSize }) => {
  const { data, loading } = useMerchandising(product?._id, 'pdp');
  const { addToCart } = useCart();
  const { openModalCart } = useModalCartContext();
  const [unchecked, setUnchecked] = useState<Record<string, boolean>>({});

  // Audit 2026-12-05: cards the server could not resolve into a purchasable
  // offer (sold out / no purchasable variant) are excluded ENTIRELY — a
  // checkbox that adds nothing is worse than no row. An offer without a price
  // still renders, but unselected + disabled: it must never be preselected
  // into a total it cannot contribute to, and never shown as a bare dash.
  const { complements, unpriced } = useMemo(() => {
    const rows = (data?.boughtTogether ?? []).slice(0, 2) as MerchandisingProduct[];
    return {
      complements: rows.filter((c) => bundleOfferPrice(c) !== null),
      unpriced: rows.filter((c) => bundleOfferOf(c) !== null && bundleOfferPrice(c) === null),
    };
  }, [data]);

  const viewedRef = useRef(false);
  useEffect(() => {
    if (viewedRef.current || complements.length === 0) return;
    viewedRef.current = true;
    viewItemListEvent({
      item_list_id: 'bought_together',
      item_list_name: 'Complete the purchase',
      items: [product, ...complements].map((p) => ({
        item_id: (p as { slug?: string }).slug,
        item_name: (p as { name?: string }).name,
      })) as GTagItem[],
    });
  }, [complements, product]);

  if (complements.length < 1) {
    // While the batched merchandising fetch is still resolving, hold the
    // section's footprint with card-shaped placeholders (CartSkeleton's
    // visual language) so the rail doesn't pop the page apart when it lands.
    if (loading && !data) {
      return (
        <section aria-label="Loading bundle suggestions" className="rounded-2xl border border-gray-200 bg-gray-50 p-4 sm:p-6">
          <div className="h-5 w-48 rounded bg-gray-200 motion-safe:animate-pulse" />
          <div className="mt-4 space-y-3" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 motion-safe:animate-pulse">
                <div className="h-12 w-12 rounded-lg bg-gray-200" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-4 w-2/3 rounded bg-gray-200" />
                  <div className="h-3 w-1/3 rounded bg-gray-100" />
                </div>
                <div className="h-4 w-20 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        </section>
      );
    }
    return null;
  }

  const selected = complements.filter((c) => !unchecked[c._id]);
  // Base line = the customer's EXACT selected variant (audit 2026-12-05): the
  // 70cl the shopper picked at ₦26,000, never the 20cl the card advertised at
  // ₦8,200. Falls back to the advertised bottle only while the page's own
  // selection is unknown.
  const basePrice =
    typeof selectedSize?.price === 'number' && selectedSize.price > 0
      ? selectedSize.price
      : advertisedPriceOf(product).price ?? null;
  const baseSizeLabel =
    selectedSize?.label ?? selectedSize?.size ?? advertisedPriceOf(product).sizeLabel ?? null;
  const total = sumBundlePrice(basePrice, selected);
  // Shared NGN money style (commerce-core) — same as the cart drawer and rails.
  const fmt = formatNaira;
  const offerHref = (item: MerchandisingProduct) => {
    const sizeId = bundleOfferOf(item)?.sizeId;
    return sizeId ? `/product/${item.slug}?size=${encodeURIComponent(sizeId)}` : `/product/${item.slug}`;
  };

  // Cart-line identity for the base: prefer the ids Detail/index.tsx handed
  // down (its data is authoritative); fall back to the standardized card
  // quick-add resolver on the same product payload. (Plain computation — it
  // must stay before any early return to keep hook order stable.)
  const fallbackLine = resolveCartLine(product, { size: selectedSize?.size ?? null });
  const baseLine =
    selectedSize?.sizeId && selectedSize?.subProductId
      ? {
          size: selectedSize.size ?? '',
          sizeId: selectedSize.sizeId,
          subProductId: selectedSize.subProductId,
          vendorName: selectedSize.vendorName ?? '',
          tenantId: selectedSize.tenantId ?? '',
          label: selectedSize.label ?? selectedSize.size ?? undefined,
        }
      : fallbackLine
        ? {
            size: fallbackLine.size,
            sizeId: fallbackLine.sizeId,
            subProductId: fallbackLine.subProductId,
            vendorName: fallbackLine.vendorName,
            tenantId: fallbackLine.tenantId,
            label: fallbackLine.size || undefined,
          }
        : null;

  const addSelected = () => {
    if (baseLine) {
      addToCart(
        product,
        baseLine.size,
        '',
        baseLine.vendorName,
        baseLine.tenantId,
        1,
        baseLine.sizeId,
        baseLine.subProductId,
        baseLine.label
      );
    } else {
      // No resolvable variant — legacy add so the CTA never dead-ends.
      addToCart(product as ProductType);
    }
    for (const item of selected) {
      // Paid placement: attribute the CPC click before the add — a failed
      // call never blocks the cart action.
      if (item.source === 'sponsored') fireSponsoredClick(item.adCampaignId);
      const offer = bundleOfferOf(item);
      if (!offer) continue;
      // Recommendation cards carry no full availableAt payload, so the cart
      // line is built from the stamped offer: reconstruct the minimal
      // public-safe fields (ids, seller name, retail price) the reducer reads.
      // The added variant is exactly the row shown, price included.
      const withOffer = {
        ...item,
        availableAt: [
          {
            _id: offer.subProductId,
            tenant: { _id: offer.tenantId, name: offer.vendorName },
            sizes: [
              {
                _id: offer.sizeId,
                size: offer.sizeLabel ?? undefined,
                pricing: { websitePrice: bundleOfferPrice(item) },
              },
            ],
          },
        ],
      } as unknown as ProductType;
      addToCart(
        withOffer,
        offer.sizeLabel ?? '',
        '',
        offer.vendorName,
        offer.tenantId,
        1,
        offer.sizeId,
        offer.subProductId,
        offer.sizeLabel ?? undefined
      );
    }
    gtagEvent('add_to_cart_merchandising', {
      item_list_id: 'bought_together',
      sources: [...complements.map((c) => c.source ?? 'unknown'), 'pdp_product'],
    });
    // The mini-cart is the confirmation surface for the bundle add (Task 12).
    openModalCart();
  };

  return (
    <section aria-label="Complete the purchase" className="rounded-2xl border border-gray-200 bg-gray-50 p-4 sm:p-6">
      <h3 className="text-base sm:text-lg font-semibold text-gray-900">Complete the purchase</h3>
      <p className="mt-1 text-sm text-gray-500">
        Customers who bought {product.name} often add these.
      </p>

      <ul className="mt-4 space-y-3">
        <li className="flex items-center gap-3">
          <span aria-hidden className="grid h-5 w-5 place-items-center rounded bg-emerald-600 text-[11px] font-bold text-white">✓</span>
          <Image
            src={product.images?.[0]?.url ?? '/placeholder.svg'}
            alt={product.name}
            width={48}
            height={48}
            className="h-12 w-12 rounded-lg object-cover"
          />
          <Link href={`/product/${product.slug}`} className="text-sm font-medium text-gray-900 hover:underline">
            {product.name}
          </Link>
          <span className="ml-auto text-sm font-semibold text-gray-900 text-right">
            {basePrice !== null ? (
              <>
                {fmt(basePrice)}
                {baseSizeLabel && <span className="ml-1 text-xs font-medium text-gray-500">· {baseSizeLabel}</span>}
              </>
            ) : (
              <span className="text-xs font-medium text-gray-500">Price unavailable</span>
            )}
          </span>
        </li>

        {[...complements, ...unpriced].map((c) => {
          const unavailable = bundleOfferPrice(c) === null;
          const price = bundleOfferPrice(c);
          const sizeLabel = bundleOfferOf(c)?.sizeLabel ?? null;
          return (
            <li key={c._id} className={`flex items-center gap-3 ${unavailable ? 'opacity-60' : ''}`}>
              <input
                type="checkbox"
                aria-label={`Include ${c.name}`}
                checked={!unavailable && !unchecked[c._id]}
                disabled={unavailable}
                title={unavailable ? 'Price unavailable' : undefined}
                onChange={() =>
                  setUnchecked((prev) => ({ ...prev, [c._id]: !prev[c._id] }))
                }
                className="h-5 w-5 rounded border-gray-300 text-emerald-600 disabled:cursor-not-allowed"
              />
              <Image
                src={c.images?.[0]?.url ?? '/placeholder.svg'}
                alt={c.name}
                width={48}
                height={48}
                className="h-12 w-12 rounded-lg object-cover"
              />
              <Link href={offerHref(c)} className="text-sm font-medium text-gray-900 hover:underline">
                {/* Mandatory disclosure on paid placements. */}
                {c.source === 'sponsored' && <SponsoredBadge />}{' '}
                {c.name}
              </Link>
              <span className="ml-auto text-sm font-semibold text-gray-900 text-right">
                {price !== null ? (
                  <>
                    {fmt(price)}
                    {sizeLabel && <span className="ml-1 text-xs font-medium text-gray-500">· {sizeLabel}</span>}
                  </>
                ) : (
                  <span className="text-xs font-medium text-gray-500">Price unavailable</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-center justify-between gap-4">
        <span className="text-sm text-gray-600">
          Total{' '}
          <strong className="text-base text-gray-900">
            {total !== null ? fmt(total) : <span className="text-sm font-medium text-gray-500">Price unavailable</span>}
          </strong>
        </span>
        <button
          type="button"
          onClick={addSelected}
          disabled={selected.length === 0}
          className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
        >
          Add selected to cart
        </button>
      </div>
    </section>
  );
};

export default BoughtTogether;
