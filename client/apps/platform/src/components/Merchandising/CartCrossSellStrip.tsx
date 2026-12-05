// client/apps/platform/src/components/Merchandising/CartCrossSellStrip.tsx
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PiCheckBold } from 'react-icons/pi';
import { gtagEvent, viewItemListEvent, type GTagItem } from '@/lib/gtag';
import { useCart, getEffectiveUnitPrice, type CartItem } from '@/context/CartContext';
import { formatNaira } from 'commerce-core';
import { cardPrice, cardAdvertisedPrice, fireSponsoredClick, useMerchandising, type MerchandisingProduct } from './useMerchandising';
import SponsoredBadge from './SponsoredBadge';
import type { ProductType } from '@/types/product.types';

interface CartLine {
  _id?: string;
  id?: string;
  quantity: number;
}

/** The cart's "primary" product drives the recommendation: highest line value. */
export const pickPrimaryLine = <T extends CartLine>(items: T[]): T | undefined =>
  items.reduce<T | undefined>((best, item) => {
    const value = getEffectiveUnitPrice(item as never) * (item.quantity || 1);
    const bestValue = best
      ? getEffectiveUnitPrice(best as never) * (best.quantity || 1)
      : -1;
    return value > bestValue ? item : best;
  }, undefined);

export const excludable = (ids: string[], cartIds: string[]): string[] => {
  const inCart = new Set(cartIds);
  return ids.filter((id) => !inCart.has(id));
};

/** "Goes well with what's in your cart" — hides itself when empty (spec §UI). */
const CartCrossSellStrip: React.FC = () => {
  // useCart() keeps the lines under `cartState.cartArray`; the test double and
  // historical call sites expose `cartArray` directly. Accept both shapes.
  const cart = useCart() as unknown as {
    cartState?: { cartArray: CartItem[] };
    cartArray?: CartItem[];
    addToCart: (product: ProductType) => void;
  };
  const cartArray = cart.cartState?.cartArray ?? cart.cartArray ?? [];
  const { addToCart } = cart;

  const primary = pickPrimaryLine(cartArray);
  const { data, loading } = useMerchandising(primary?._id ?? primary?.id, 'cart');
  // Quick-add confirmation: the button itself flips to "Added" briefly, then
  // the add keeps the surrounding surface (drawer on /cart page) open so the
  // shopper keeps their place — the cart-embedded merchandising pattern.
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  // Hook-order discipline: all hooks run before the hide-when-empty early
  // returns below, so `suggestions` lives in a memo over the same inputs.
  const suggestions = useMemo(() => {
    if (!cartArray.length || !data) return [] as MerchandisingProduct[];
    const cartIds = cartArray
      .map((i) => (i as { _id?: string; id?: string })._id ?? (i as { id?: string }).id)
      .filter(Boolean) as string[];
    return excludable(
      data.crossSells.map((p) => p._id),
      cartIds
    )
      .map((id) => data.crossSells.find((p) => p._id === id))
      .filter((p): p is MerchandisingProduct => !!p && cardPrice(p) !== null)
      .slice(0, 4);
  }, [cartArray, data]);

  const viewedRef = useRef(false);
  useEffect(() => {
    if (viewedRef.current || suggestions.length === 0) return;
    viewedRef.current = true;
    viewItemListEvent({
      item_list_id: 'cart_cross_sell',
      item_list_name: 'Goes well with your cart',
      items: suggestions.map((p) => ({
        item_id: p.slug,
        item_name: p.name,
      })) as GTagItem[],
    });
  }, [suggestions]);

  if (!cartArray.length) return null;

  // Hold the grid's footprint while the batched merchandising fetch resolves —
  // same skeleton language as CartSkeleton. On failure the section hides
  // itself (non-critical rail) rather than showing a stuck skeleton.
  if (loading && !data) {
    return (
      <section aria-label="Loading suggestions" className="mt-8 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
        <div className="h-5 w-64 rounded bg-gray-200 motion-safe:animate-pulse" />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl bg-gray-50 p-3 motion-safe:animate-pulse">
              <div className="mb-2 h-16 w-16 rounded-lg bg-gray-200" />
              <div className="mb-2 h-4 w-3/4 rounded bg-gray-200" />
              <div className="h-4 w-1/2 rounded bg-gray-100" />
              <div className="mt-3 h-7 w-full rounded-full bg-gray-100" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!data) return null;

  if (suggestions.length === 0) return null;
  const fmt = formatNaira;

  return (
    <section aria-label="Goes well with your cart" className="mt-8 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
      <h2 className="text-base font-semibold text-gray-900">Goes well with what&apos;s in your cart</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {suggestions.map((p) => {
          // The advertised price names its bottle (audit 2026-12-04) and links
          // to it preselected (?size=) so the clicked price is the page price.
          const adv = cardAdvertisedPrice(p);
          const href = adv.sizeId
            ? `/product/${p.slug}?size=${encodeURIComponent(adv.sizeId)}`
            : `/product/${p.slug}`;
          return (
            <div key={p._id} className="flex flex-col items-start gap-2 rounded-xl bg-gray-50 p-3">
              {p.source === 'sponsored' && <SponsoredBadge />}
              <Image
                src={p.images?.[0]?.url ?? '/placeholder.svg'}
                alt={p.name}
                width={64}
                height={64}
                className="h-16 w-16 rounded-lg object-cover"
              />
              <Link href={href} className="text-sm font-medium text-gray-900 hover:underline">
                {p.name}
              </Link>
              {adv.price !== null && (
                <span className="text-sm font-semibold text-gray-900">
                  {adv.isFrom ? 'From ' : ''}{fmt(adv.price)}
                  {adv.sizeLabel && (
                    <span className="ml-1 text-xs font-medium text-gray-500">· {adv.sizeLabel}</span>
                  )}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  // Paid placement: the CPC click is attributed before the
                  // add — a failed call never blocks the cart action.
                  if (p.source === 'sponsored') fireSponsoredClick(p.adCampaignId);
                  addToCart(p as unknown as ProductType);
                  gtagEvent('add_to_cart_merchandising', {
                    item_list_id: 'cart_cross_sell',
                    sources: [p.source ?? 'unknown'],
                  });
                  setAddedIds((prev) => new Set(prev).add(p._id));
                  window.setTimeout(() => {
                    setAddedIds((prev) => {
                      const next = new Set(prev);
                      next.delete(p._id);
                      return next;
                    });
                  }, 1600);
                }}
                aria-live="polite"
                className={`mt-auto w-full rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  addedIds.has(p._id)
                    ? 'bg-green-600 text-white'
                    : 'border border-gray-900 text-gray-900 hover:bg-gray-900 hover:text-white'
                }`}
              >
                {addedIds.has(p._id) ? (
                  <span className="inline-flex items-center justify-center gap-1">
                    <PiCheckBold size={11} aria-hidden /> Added
                  </span>
                ) : (
                  'Quick add'
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default CartCrossSellStrip;
