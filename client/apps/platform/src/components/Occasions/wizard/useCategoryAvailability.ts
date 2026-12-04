'use client';
import { useEffect, useState } from 'react';
import { timedSignal } from '@/lib/abortSignal';
import { catalogueSearchUrl } from './useCatalogueOffers';

/** Categories the shop has no in-stock product in are hidden on the categories
 * step (user request, 1 Dec 2026). Only a SUCCESSFUL empty answer hides a
 * card: while checking, on a timeout or an API error the card stays, so a slow
 * or broken API never empties the step. */
const CONCURRENCY = 4;
const TIMEOUT_MS = 10000;
const CACHE_MS = 5 * 60 * 1000;
const STOCKED = new Map<string, { at: number; stocked: boolean }>();

/** Pure: does a search response hold at least one product? `null` = unknown. */
export function stockedFromResponse(body: unknown): boolean | null {
  const products = (body as { data?: { products?: unknown } } | null)?.data?.products;
  return Array.isArray(products) ? products.length > 0 : null;
}

/** Pure: the ids to hide — confirmed empty only. */
export function emptyCategoryIds(ids: readonly string[], stocked: Record<string, boolean | undefined>): Set<string> {
  return new Set(ids.filter(id => stocked[id] === false));
}

function cached(id: string): boolean | undefined {
  const hit = STOCKED.get(id);
  return hit && Date.now() - hit.at < CACHE_MS ? hit.stocked : undefined;
}

/** Checks each id with a one-product in-stock search (same category slugs as
 * the price sample) and returns the ids confirmed to have no product. */
export function useCategoryAvailability(ids: readonly string[]): Set<string> {
  const key = [...new Set(ids)].sort().join(',');
  const [stocked, setStocked] = useState<Record<string, boolean | undefined>>(() => Object.fromEntries(ids.map(id => [id, cached(id)])));
  useEffect(() => {
    const origin = process.env.NEXT_PUBLIC_API_URL;
    const wanted = key ? key.split(',') : [];
    const known = Object.fromEntries(wanted.map(id => [id, cached(id)]));
    setStocked(known);
    if (!origin) return;
    const queue = wanted.filter(id => known[id] === undefined);
    if (!queue.length) return;
    const controller = new AbortController();
    async function worker() {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        const attempt = timedSignal(controller.signal, TIMEOUT_MS);
        try {
          const response = await fetch(catalogueSearchUrl(origin as string, id, { limit: 1 }), { signal: attempt.signal });
          if (!response.ok) continue;
          const result = stockedFromResponse(await response.json());
          if (result === null || controller.signal.aborted) continue;
          STOCKED.set(id, { at: Date.now(), stocked: result });
          const checked = id;
          setStocked(current => ({ ...current, [checked]: result }));
        } catch {
          // Unknown stays visible; the price sample reports its own failures.
          if (controller.signal.aborted) return;
        }
      }
    }
    void Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
    return () => controller.abort();
  }, [key]);
  return emptyCategoryIds(key ? key.split(',') : [], stocked);
}
