'use client';
import { useEffect, useMemo, useState } from 'react';
import type { PlanningOffer } from '@/lib/occasionBudgetPlan';
import { signalWithTimeout } from '@/lib/abortSignal';

/** Pack rate for one planning offer id (`seller:size`). */
export type PackRate = { packUnitPrice: number; packThreshold: number };
type Rates = Record<string, PackRate>;

const TIMEOUT_MS = 12_000;
/** At most this many product-page requests at once (~2s each locally) — the
 * planner must never flood the API (~30 at once took the local API down). */
const PARALLEL = 4;
/** Slug → the pack rates of every seller/size on that product. Session-long:
 * the planner is an estimate and the cart re-checks prices at checkout. */
const CACHE = new Map<string, Promise<Rates>>();

/** `/product/<slug>?seller=…&size=…` → slug. */
export const offerSlug = (offer: Pick<PlanningOffer, 'href'>) => {
  const match = offer.href?.match(/^\/product\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
};

type SlugPayload = { data?: { product?: SlugProduct } & SlugProduct };
type SlugProduct = { availableAt?: Array<{ _id?: string; sizes?: Array<{ _id?: string; pricing?: { packUnitPrice?: number | null; packThreshold?: number | null } }> }> };

/** Pull every seller/size pack rate out of a product-page payload. */
export function ratesFromProduct(product: SlugProduct | undefined): Rates {
  const rates: Rates = {};
  for (const seller of product?.availableAt ?? []) for (const size of seller.sizes ?? []) {
    const unit = size.pricing?.packUnitPrice, threshold = size.pricing?.packThreshold;
    if (seller._id && size._id && typeof unit === 'number' && unit > 0 && typeof threshold === 'number' && threshold >= 2) {
      rates[`${seller._id}:${size._id}`] = { packUnitPrice: unit, packThreshold: threshold };
    }
  }
  return rates;
}

function load(origin: string, slug: string): Promise<Rates> {
  const cached = CACHE.get(slug);
  if (cached) return cached;
  const request = fetch(`${origin}/api/products/slug/${encodeURIComponent(slug)}`, { signal: signalWithTimeout(new AbortController().signal, TIMEOUT_MS) })
    .then(response => response.ok ? response.json() as Promise<SlugPayload> : Promise.reject(new Error(String(response.status))))
    .then(body => ratesFromProduct(body.data?.product ?? body.data))
    // A failed lookup just means "no pack rate shown"; forget it so a later
    // render can retry.
    .catch(() => { CACHE.delete(slug); return {}; });
  CACHE.set(slug, request);
  return request;
}

/** Storefront pack rates (`packUnitPrice` from `packThreshold` bottles) for
 * the offers on the customer's list. Search/card payloads omit them — only
 * the product page has them — so each listed product is fetched once, four
 * at a time. Returns offer id → rate; offers without one are absent. */
export function usePackRates(offers: PlanningOffer[]): Rates {
  const [rates, setRates] = useState<Rates>({});
  // List order (not alphabetical), so every category's brands start loading
  // early; the key is order-free so re-renders don't refetch.
  const slugs = useMemo(() => [...new Set(offers.map(offerSlug).filter((slug): slug is string => !!slug))], [offers]);
  const slugKey = [...slugs].sort().join('|');

  useEffect(() => {
    const origin = process.env.NEXT_PUBLIC_API_URL;
    if (!origin || !slugs.length) return;
    let live = true;
    const queue = [...slugs];
    const worker = async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        const found = await load(origin, slug);
        if (live && Object.keys(found).length) setRates(prev => ({ ...prev, ...found }));
      }
    };
    void Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugKey]);

  return rates;
}

/** Offers with their pack rate attached (unchanged objects when none). */
export function withPackRates<T extends PlanningOffer>(offers: T[], rates: Rates): T[] {
  return offers.map(offer => rates[offer.id] ? { ...offer, ...rates[offer.id] } : offer);
}
