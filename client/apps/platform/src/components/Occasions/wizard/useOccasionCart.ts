'use client';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/context/CartContext';
import { signalWithTimeout } from '@/lib/abortSignal';
import { cartWants, resolveCartLine, settleCart, type CartBlocked, type CartLine, type CartSourceRow, type CartWant } from '@/lib/occasionCartLines';
import type { ProductType } from '@/types/product.types';
import { catalogueSearchUrl } from './useCatalogueOffers';
import { fetchProductPage } from './usePastedListMatches';

/** Review step "Add to cart and pay" (3 Dec 2026). Checks every review row
 * against its live product page (stock, listing, size) and adds the ones that
 * can be bought to the REAL storefront cart through `useCart().addToCart` —
 * the same call the product cards and merchandising use. Identity and
 * quantity only: the cart prices each line from the product page and checkout
 * re-prices it on the server. Pure rules: lib/occasionCartLines.ts. */

const CONCURRENCY = 4;

/** A brand picked from a search whose page this session never loaded (the
 * plan was restored): find its product by name, then the listing by id. */
async function productForOffer(want: CartWant): Promise<ProductType | null> {
  if (want.slug) return fetchProductPage(want.slug);
  const origin = process.env.NEXT_PUBLIC_API_URL;
  const listing = want.offerId?.split(':')[0];
  if (!origin || !listing) return null;
  try {
    const response = await fetch(catalogueSearchUrl(origin, '', { q: want.name, limit: 12 }), { signal: signalWithTimeout(new AbortController().signal, 12000) });
    if (!response.ok) return null;
    const body: { data?: { products?: ProductType[] } } = await response.json();
    const found = (body.data?.products ?? []).find(product => product.slug && (product.availableAt ?? []).some(seller => seller._id === listing));
    return found?.slug ? fetchProductPage(found.slug) : null;
  } catch {
    return null;
  }
}

export type OccasionCartPlan = {
  status: 'checking' | 'ready';
  lines: CartLine<ProductType>[];
  blocked: CartBlocked[];
  /** Review rows that go in the cart in full (a suggested-brands row counts once). */
  rowsInCart: number;
};

/** `enabled` false = no product reads yet (the customer has not chosen the
 * cart); the plan stays "checking" until it is turned on. */
export function useOccasionCart(rows: CartSourceRow[], enabled = true) {
  const { cartState, addToCart, updateQuantity } = useCart();
  const cart = useRef(cartState.cartArray);
  cart.current = cartState.cartArray;
  const key = JSON.stringify(rows.map(row => [row.id, row.name, row.size, row.quantity, row.unit, row.status, row.href ?? '', (row.basis ?? []).map(brand => [brand.id, brand.units, brand.href ?? ''])]));
  const [plan, setPlan] = useState<OccasionCartPlan & { key: string }>({ key: '', status: 'checking', lines: [], blocked: [], rowsInCart: 0 });

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const { wants, blocked } = cartWants(rows);
    const resolved = new Map<string, { line?: CartLine<ProductType>; blocked?: CartBlocked }>();
    const queue = [...wants];
    const blockedFor = (want: CartWant, reason: CartBlocked['reason'] = 'unreadable'): CartBlocked =>
      ({ id: want.id, name: want.name, quantity: want.quantity, unit: want.unit, reason, ...(want.rowId ? { rowId: want.rowId } : {}), ...(want.item ? { item: true } : {}) });
    void Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      for (let want = queue.shift(); want; want = queue.shift()) {
        try {
          const result = resolveCartLine(want, await productForOffer(want));
          resolved.set(want.id, result.ok ? { line: result.line } : { blocked: result.blocked });
        } catch (error) {
          // One unexpected failure must not strand the whole plan on the
          // "Checking…" spinner: this want goes to our team instead.
          console.error('[occasion planner] cart line check failed for', want.name, error);
          resolved.set(want.id, { blocked: blockedFor(want) });
        }
      }
    })).then(() => {
      if (!live) return;
      setPlan({ key, status: 'ready', ...settleCart(rows, wants, blocked, resolved) });
    }).catch(error => {
      // Belt and braces: settle whatever resolved, the rest goes to our team.
      if (!live) return;
      console.error('[occasion planner] cart stock check failed', error);
      const left = wants.filter(want => !resolved.has(want.id)).map(want => blockedFor(want));
      setPlan({ key, status: 'ready', lines: [], blocked: [...blocked, ...left], rowsInCart: 0 });
    });
    return () => { live = false; };
    // `key` is the rows' identity; `rows` is a fresh array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  /** Puts the cart lines in the cart. A line already there (same listing and
   * size — e.g. the customer came back and pressed again) is raised to the
   * planned quantity, never doubled. Returns how many lines it touched. */
  function addAll(): number {
    let count = 0;
    for (const { product, seller, size, quantity } of plan.key === key ? plan.lines : []) {
      const existing = cart.current.find(item => item.selectedSubProductId === seller._id && item.selectedSizeId === size._id);
      if (existing) {
        if (existing.quantity < quantity) updateQuantity(existing.cartItemId, quantity);
      } else {
        // Same shape as the merchandising add: the product narrowed to this
        // one listing and size, so the cart reads that listing's own price.
        const selected = { ...product, availableAt: [{ ...seller, sizes: [size] }] } as ProductType;
        addToCart(selected, size.size, size.colorName || '', seller.tenant.name, seller.tenant._id, quantity, size._id, seller._id, size.displayName || size.size);
      }
      count += 1;
    }
    return count;
  }

  const current = plan.key === key ? plan : { status: 'checking' as const, lines: [], blocked: [], rowsInCart: 0 };
  return { ...current, addAll };
}
