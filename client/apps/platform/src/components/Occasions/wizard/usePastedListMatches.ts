'use client';
import { useEffect, useState } from 'react';
import { purchasableOffers, productId } from '@/components/Merchandising/offers';
import { parsePackListing } from '@/utils/offerPack';
import { signalWithTimeout } from '@/lib/abortSignal';
import { closestCandidates, rankCandidates, searchQueries, packInfoFromProduct, withPackInfo, type ListCandidate, type PackInfo, type ParsedListLine } from '@/lib/occasionListParse';
import type { ProductType } from '@/types/product.types';
import { catalogueSearchUrl } from './useCatalogueOffers';
import { plannerKeyForCategory } from '@/lib/occasionListCoverage';

/** "I already have a list" matcher: one public catalogue search per pasted
 * line (widening to the longest word, then a 4-letter prefix, until a match
 * scores), through a pool of 4 — ~30 parallel searches crashed the local API
 * before. Prices on candidates are display-only; requests never carry them. */
const CONCURRENCY = 4;
const TIMEOUT_MS = 12000;
const LIMIT = 12;
const CACHE = new Map<string, { at: number; candidates: ListCandidate[] }>();
const CACHE_MS = 5 * 60 * 1000;
const PACK_LABEL = /(?:\d\s*[x×]|pack|case|carton|crate)/i;
/** "1L (PET)", "600ml  (PET)", "1.5 Liter" → ml, for labels the shared
 * volume resolver leaves blank. */
const labelMl = (label: string): number | undefined => {
  const match = label.match(/(\d+(?:\.\d+)?)\s*(ml|cl|l|ltr|liters?|litres?)\b/i);
  if (!match) return undefined;
  const unit = match[2].toLowerCase();
  const ml = Number(match[1]) * (unit === 'ml' ? 1 : unit === 'cl' ? 10 : 1000);
  return Number.isFinite(ml) && ml > 0 ? ml : undefined;
};

/** A catalogue card → what the review needs: single containers (cheapest
 * listing per size label) plus the product's case listings. */
export function listCandidateFromProduct(product: ProductType): ListCandidate | null {
  const id = productId(product);
  if (!id || !product.slug || product.isGiftPackaging || !product.name?.trim()) return null;
  const sizes = new Map<string, ListCandidate['sizes'][number]>();
  const packs: ListCandidate['packs'] = [];
  for (const offer of purchasableOffers(product)) {
    const label = String(offer.size.displayName || offer.size.size || '').replace(/\s+/g, ' ').trim();
    if (!label) continue;
    const pack = parsePackListing(label);
    if (pack && pack.packSize >= 2) { packs.push(pack); continue; }
    // No measurable volume ("unit-single") = not a drink (fudge, glassware).
    const volumeMl = offer.volume || labelMl(label);
    if (PACK_LABEL.test(label) || !volumeMl) continue;
    const existing = sizes.get(label.toLowerCase());
    if (!existing || offer.price < existing.price) sizes.set(label.toLowerCase(), { label, volumeMl, price: offer.price });
  }
  if (!sizes.size) return null;
  const image = product.primaryImage?.url ?? product.images?.[0]?.url;
  const category = plannerKeyForCategory(product.category as { slug?: string; type?: string } | string | undefined);
  return { productId: id, slug: product.slug, name: product.name.trim(), ...(image ? { image } : {}), ...(category ? { category } : {}), sizes: [...sizes.values()], packs };
}

/** One search → candidates (cached briefly; prices and stock move). */
export async function searchListCandidates(q: string, signal: AbortSignal): Promise<ListCandidate[]> {
  const origin = process.env.NEXT_PUBLIC_API_URL;
  if (!origin) throw new Error('Catalogue search is unavailable');
  const url = catalogueSearchUrl(origin, '', { q, limit: LIMIT });
  const cached = CACHE.get(url);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.candidates;
  const response = await fetch(url, { signal: signalWithTimeout(signal, TIMEOUT_MS) });
  if (!response.ok) throw new Error('Catalogue search failed');
  const body: { data?: { products?: ProductType[] } } = await response.json();
  const candidates = (body.data?.products ?? []).map(listCandidateFromProduct).filter((entry): entry is ListCandidate => entry !== null);
  CACHE.set(url, { at: Date.now(), candidates });
  return candidates;
}

const PRODUCT_CACHE = new Map<string, { at: number; product: Promise<ProductType | null> }>();
/** One product page payload (cached briefly; shared by pack info and list facts). */
export function fetchProductPage(slug: string): Promise<ProductType | null> {
  const cached = PRODUCT_CACHE.get(slug);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.product;
  const origin = process.env.NEXT_PUBLIC_API_URL;
  const product = !origin ? Promise.resolve(null) : fetch(`${origin.replace(/\/$/, '')}/api/products/slug/${encodeURIComponent(slug)}`, { signal: signalWithTimeout(new AbortController().signal, TIMEOUT_MS) })
    .then(response => response.ok ? response.json() : null)
    .then((body: { data?: unknown } | null) => {
      const data = body?.data as { product?: unknown } | undefined;
      return ((data?.product ?? data) ?? null) as ProductType | null;
    })
    .catch(error => { PRODUCT_CACHE.delete(slug); console.error('[occasion planner] product lookup failed for', slug, error); return null; });
  PRODUCT_CACHE.set(slug, { at: Date.now(), product });
  return product;
}

/** Pack offers for one product (a failure just means "pack size to confirm"). */
export function fetchPackInfo(slug: string): Promise<PackInfo> {
  return fetchProductPage(slug).then(product => packInfoFromProduct(product as Parameters<typeof packInfoFromProduct>[0]));
}

/** A list item's product → its planner category and sizes with prices (pack
 * rates applied), for the sidebar. Null when the product cannot be read. */
export function fetchListCandidate(slug: string): Promise<ListCandidate | null> {
  return fetchProductPage(slug).then(product => {
    if (!product) return null;
    const candidate = listCandidateFromProduct(product);
    return candidate ? withPackInfo(candidate, packInfoFromProduct(product as Parameters<typeof packInfoFromProduct>[0])) : null;
  });
}

/** List candidates for the given slugs, filled in as they arrive (pool of 4). */
export function useListCandidates(slugs: string[]): Record<string, ListCandidate | null> {
  const [found, setFound] = useState<Record<string, ListCandidate | null>>({});
  const key = [...new Set(slugs)].sort().join('|');
  useEffect(() => {
    let live = true;
    const queue = (key ? key.split('|') : []).filter(slug => !(slug in found));
    void Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      for (let slug = queue.shift(); slug !== undefined; slug = queue.shift()) {
        const candidate = await fetchListCandidate(slug);
        if (live) setFound(prev => ({ ...prev, [slug!]: candidate }));
      }
    }));
    return () => { live = false; };
    // `found` only skips slugs already read; re-run when the list's products change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return found;
}

/** Pack offers for the chosen products, keyed by slug, filled in as they arrive. */
export function usePackInfo(slugs: string[]): Record<string, PackInfo> {
  const [infos, setInfos] = useState<Record<string, PackInfo>>({});
  const key = [...new Set(slugs)].sort().join('|');
  useEffect(() => {
    let live = true;
    const wanted = key ? key.split('|') : [];
    (async () => {
      // A pool of 4, like the list search — the local API falls over under ~30 at once.
      const queue = wanted.filter(slug => !(slug in infos));
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
        for (let slug = queue.shift(); slug !== undefined; slug = queue.shift()) {
          const info = await fetchPackInfo(slug);
          if (live) setInfos(prev => ({ ...prev, [slug!]: info }));
        }
      }));
    })();
    return () => { live = false; };
    // `infos` only skips slugs already fetched; re-run when the chosen products change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return infos;
}

/** `closest` is only filled when nothing matched: same-brand bottles the
 * customer can pick instead ("martell vsop" → Martell VS, XO…). */
export type LineMatch = { status: 'searching' | 'done' | 'failed'; candidates: ListCandidate[]; closest?: ListCandidate[] };

/** Matches for `lines` (in order). A new list aborts the previous run. */
export function usePastedListMatches(lines: ParsedListLine[], runKey: number): LineMatch[] {
  const [matches, setMatches] = useState<LineMatch[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const results: LineMatch[] = lines.map(() => ({ status: 'searching', candidates: [] }));
    setMatches([...results]);
    if (!lines.length) return;
    async function matchLine(line: ParsedListLine): Promise<{ candidates: ListCandidate[]; closest: ListCandidate[] }> {
      let failures = 0;
      const queries = searchQueries(line.name);
      const seen: ListCandidate[] = [];
      for (const q of queries) {
        try {
          const found = await searchListCandidates(q, controller.signal);
          const ranked = rankCandidates(line.name, found);
          if (ranked.length) return { candidates: ranked.slice(0, 6), closest: [] };
          seen.push(...found);
        } catch (error) {
          if (controller.signal.aborted) throw error;
          failures++;
        }
      }
      if (failures === queries.length) throw new Error('Catalogue search failed');
      return { candidates: [], closest: closestCandidates(line.name, seen) };
    }
    async function worker(queue: number[]) {
      for (let index = queue.shift(); index !== undefined; index = queue.shift()) {
        try {
          results[index] = { status: 'done', ...await matchLine(lines[index]) };
        } catch (error) {
          if (controller.signal.aborted) return;
          console.error('[occasion planner] list match failed for', lines[index].name, error);
          results[index] = { status: 'failed', candidates: [] };
        }
        if (!controller.signal.aborted) setMatches([...results]);
      }
    }
    const queue = lines.map((_, index) => index);
    void Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker(queue)));
    return () => controller.abort();
    // `lines` is re-parsed on every render; `runKey` marks a new paste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);
  return matches;
}
