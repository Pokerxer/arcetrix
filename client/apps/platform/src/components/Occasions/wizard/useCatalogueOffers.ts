'use client';
import { useEffect, useState } from 'react';
import { purchasableOffers, offerHref } from '@/components/Merchandising/offers';
import { purchaseLimits } from '@/components/Product/Detail/purchase-quantity';
import { fineToGroup, typeOfFine } from '@/lib/occasionCategories';
import { parsePackListing } from '@/utils/offerPack';
import type { PriceTier } from '@/lib/wizardState';
import type { PlanningOffer } from '@/lib/occasionBudgetPlan';
import type { ProductType } from '@/types/product.types';
import { timedSignal } from '@/lib/abortSignal';

const UNQUOTED = ['syrups', 'mixers'];
/** Planner keys whose catalogue category slug differs. "cocktails" was
 * searched as category=cocktails (no such category) and also skipped as
 * unquoted, so ready-to-drink cocktails never showed a brand. */
const CATEGORY_SLUG: Record<string, string> = { cocktails: 'ready-to-drink-cocktails' };
/** Single-serve drinks (RTD cocktails, beer, cider): their 25–60cl bottles and
 * cans ARE the party unit, so
 * the 50cl alcohol minimum does not apply. */
const SINGLE_SERVE = new Set(['cocktails', 'beer', 'cider']);
/** Alcoholic event bottles start at 50cl — minis and 33cl spirits are not
 * party stock (user rule). Non-alcoholic keeps cans, 30cl juice, etc. */
const MIN_ALCOHOL_BOTTLE_ML = 500;
/** ~25 parallel searches starve each other and ALL time out; a small worker
 * pool resolves the full catalogue in a few seconds. */
const CONCURRENCY = 4;
const TIMEOUT_MS = 12000;
/** Per-category sample cache: the sample is refetched whenever the category
 * set changes (types → categories → build), so already-checked categories
 * answer instantly. Short TTL — prices and stock move; Retry bypasses it. */
const SAMPLE_CACHE = new Map<string, { at: number; products: ProductType[] }>();
const CACHE_MS = 5 * 60 * 1000;
const PACK_LABEL = /(?:\d\s*[x×]|pack|case|carton)/i;

/** A single bottle's volume from its listing label, allowing a word-only note
 * in brackets ("150cl (Magnum)", "70cl (Standard)") and litre spellings
 * ("1.75 Liter"). The shared reader takes only bare "70cl" labels, so these
 * sizes had no volume and were dropped. Anything with a number, pack, case or
 * crate in the note stays out — "75cl (6 Pack)" is not a bottle. */
export function bottleLabelMl(label: string | undefined): number | undefined {
  const match = String(label ?? '').trim().match(/^(?:(?:bottle|can)\s+)?(\d+(?:\.\d+)?)\s*(ml|cl|l|ltr|liters?|litres?)(?:\s*\(([^)]*)\))?$/i);
  if (!match || (match[3] !== undefined && /\d|pack|case|carton|crate|\bx\b|×/i.test(match[3]))) return undefined;
  const unit = match[2].toLowerCase();
  const ml = Number(match[1]) * (unit === 'ml' ? 1 : unit === 'cl' ? 10 : 1000);
  return Number.isFinite(ml) && ml > 0 ? Math.round(ml) : undefined;
}

function alcoholOk(product: ProductType, key: string): boolean {
  if (product.isGiftPackaging || !product.name?.trim()) return false;
  const free = product.abv === 0 || (product.abv == null && product.isAlcoholic === false);
  return fineToGroup(key) === 'alcohol-free' ? free : !free && (Number(product.abv) > 0 || product.isAlcoholic === true);
}

/** Catalogue cards → planning offers for one category: ONE row per product —
 * 75cl → 1L → cheapest single container — with the SAME seller's case SKU
 * attached when it holds that bottle size (a 24×33cl case never prices a 75cl
 * bottle). When the product comes in more than one single-bottle size, every
 * size (cheapest listing per volume, each with its own case) rides along in
 * `sizes`, smallest first, so the brand row can switch size. Shared by the
 * sample hook and the build step's brand search. */
export function planningOffersFromProducts(products: ProductType[], key: string): PlanningOffer[] {
  const alcoholic = fineToGroup(key) !== 'alcohol-free' && !SINGLE_SERVE.has(key);
  return products.filter(product => alcoholOk(product, key)).flatMap(product => {
    const singles = purchasableOffers(product)
      .map(offer => offer.volume && offer.volume > 0 ? offer : { ...offer, volume: bottleLabelMl(offer.size.size) ?? bottleLabelMl(offer.size.displayName) })
      .filter(offer => offer.volume && offer.volume > 0 &&
      !PACK_LABEL.test(`${offer.size.size} ${offer.size.displayName ?? ''}`) &&
      (!alcoholic || (offer.volume as number) >= MIN_ALCOHOL_BOTTLE_ML));
    if (!singles.length) return [];
    const bottle = singles.find(offer => offer.volume === 750)
      ?? singles.find(offer => offer.volume === 1000)
      ?? [...singles].sort((a, b) => a.price - b.price)[0];
    const image = product.primaryImage?.url ?? product.images?.[0]?.url;
    const subCategory = typeof product.subCategory === 'string' ? product.subCategory : product.subCategory?._id;
    const brand = product.brand?._id;
    const toOffer = (single: typeof bottle): PlanningOffer => {
      let pack: { packSize: number; packPrice: number } | undefined;
      const sellers = [...(product.availableAt ?? [])].sort((a, b) => Number(b._id === single.seller._id) - Number(a._id === single.seller._id));
      for (const seller of sellers) {
        for (const size of seller.sizes ?? []) {
          const label = `${size.size ?? ''} ${'displayName' in size && size.displayName ? size.displayName : ''}`;
          const parsed = parsePackListing(label);
          const price = size.pricing?.websitePrice;
          if (!parsed || parsed.packSize < 2 || typeof price !== 'number' || price <= 0) continue;
          if (parsed.bottleMl && Math.abs(parsed.bottleMl - (single.volume as number)) > 5) continue;
          // keep the best per-bottle deal
          if (!pack || price / parsed.packSize < pack.packPrice / pack.packSize) pack = { packSize: parsed.packSize, packPrice: price };
        }
        if (pack && seller._id === single.seller._id) break;
      }
      return {
        key, id: `${single.seller._id}:${single.size._id}`, name: product.name.trim(),
        sizeLabel: String(single.size.displayName || single.size.size || '').trim() || undefined,
        volumeMl: single.volume as number, price: single.price, stock: purchaseLimits(single.size).max,
        href: offerHref(single), ...(image ? { image } : {}), ...(subCategory ? { subCategory } : {}), ...(brand ? { brand } : {}), ...pack,
      };
    };
    // One listing per volume: the chosen bottle for its own volume, else the cheapest.
    const perVolume = new Map<number, typeof bottle>();
    for (const single of singles) {
      const volume = single.volume as number;
      const current = perVolume.get(volume);
      if (single === bottle || !current || (current !== bottle && single.price < current.price)) perVolume.set(volume, single);
    }
    const main = toOffer(bottle);
    if (perVolume.size < 2) return [main];
    const sizes = [...perVolume.values()].sort((a, b) => (a.volume as number) - (b.volume as number)).map(single => single === bottle ? main : toOffer(single));
    return [{ ...main, sizes: sizes.map(entry => ({ ...entry })) }];
  });
}

/** Same product listed twice in ONE category → keep its cheapest row. The key
 * is part of identity: a product that belongs to two categories stays in both. */
export function dedupeOffers(offers: PlanningOffer[]): PlanningOffer[] {
  const best = new Map<string, PlanningOffer>();
  for (const entry of offers) {
    const id = `${entry.key}|${entry.name.toLowerCase()}`;
    const existing = best.get(id);
    if (!existing || entry.price < existing.price) best.set(id, entry);
  }
  return [...best.values()];
}

/** An empty `key` searches the whole catalogue (the pasted-list matcher). */
export function catalogueSearchUrl(origin: string, key: string, options: { q?: string; sort?: string; limit?: number } = {}): string {
  const query = new URLSearchParams({ ...(key ? { category: CATEGORY_SLUG[key] ?? key } : {}), fields: 'card', inStock: 'true', limit: String(options.limit ?? 12), searchMode: 'text', useEmbeddings: 'false' });
  if (options.q) query.set('q', options.q);
  if (options.sort) query.set('sort', options.sort);
  return `${origin}/api/products/search?${query}`;
}

/** Public catalogue offers for the wizard's planning estimate — real NGN
 * prices, measured sizes, purchase stock limits. Water is always quoted;
 * syrups and mixers stay unquoted. Prices never enter the request.
 *
 * Sample order follows the per-type price tier: cheap → price_low, premium →
 * price_high, standard → relevance. A stated budget alone implies cheap picks. */
export function useCatalogueOffers(categories: readonly string[], budget?: number, enabled = true, priceTiers?: Partial<Record<string, PriceTier>>): { offers: PlanningOffer[]; status: string; retry: () => void } {
  const [offers, setOffers] = useState<PlanningOffer[]>([]);
  const [status, setStatus] = useState(categories.length ? 'Checking available catalogue offers…' : 'Choose categories to check catalogue sizes and prices.');
  const [retry, setRetry] = useState(0);
  const selectionKey = enabled ? [...new Set([...categories, 'water'])].sort().join(',') : '';
  const tierKey = JSON.stringify(priceTiers ?? {});
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setStatus('Checking available catalogue offers…');
    const origin = process.env.NEXT_PUBLIC_API_URL;
    if (!origin) { setStatus('Catalogue pricing is unavailable. Quantities use labelled assumed sizes.'); return; }
    const keys = selectionKey.split(',').filter(key => key && !UNQUOTED.includes(key));
    const collected: PlanningOffer[] = [];
    let failed = false;
    const retried = new Set<string>();
    async function fetchKey(key: string, attempt: { signal: AbortSignal }) {
      const tier = priceTiers?.[typeOfFine(key)] ?? (budget !== undefined ? 'cheap' : 'standard');
      const sort = tier === 'cheap' ? 'price_low' : tier === 'premium' ? 'price_high' : undefined;
      const url = catalogueSearchUrl(origin as string, key, { sort });
      const cached = SAMPLE_CACHE.get(url);
      let products: ProductType[];
      if (cached && Date.now() - cached.at < CACHE_MS) products = cached.products;
      else {
        const response = await fetch(url, { signal: attempt.signal });
        if (!response.ok) throw new Error('Catalogue unavailable');
        const body: { data?: { products?: ProductType[] } } = await response.json();
        products = body.data?.products ?? [];
        SAMPLE_CACHE.set(url, { at: Date.now(), products });
      }
      const mapped = planningOffersFromProducts(products, key);
      // The search sort is a hint, not a guarantee: value picks lead with the
      // cheapest bottle, premium with the dearest, so the default brands match
      // the price range the customer chose.
      if (tier === 'cheap') mapped.sort((a, b) => a.price - b.price);
      if (tier === 'premium') mapped.sort((a, b) => b.price - a.price);
      return mapped;
    }
    async function worker(queue: string[]) {
      for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
        const attempt = timedSignal(controller.signal, TIMEOUT_MS);
        try {
          collected.push(...await fetchKey(key, attempt));
          // stream each category into the estimate as it lands
          if (!controller.signal.aborted) setOffers(dedupeOffers(collected));
        } catch (error) {
          if (controller.signal.aborted) return;
          // The self-timeout reaches the catch as a bare AbortError ("Fetch
          // is aborted" in Safari): an expected, handled degradation — warn,
          // don't stack-trace. Anything else is a genuine failure.
          if (attempt.didTimeOut()) console.warn(`[occasion planner] catalogue sample timed out for "${key}"`);
          else console.error('[occasion planner] catalogue sample failed for', key, error);
          // One automatic retry (a cold API can take one slow first query);
          // after that the honest "Retry" status takes over.
          if (!retried.has(key)) { retried.add(key); queue.push(key); continue; }
          failed = true;
        }
      }
    }
    async function read() {
      const queue = [...keys];
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length || 1) }, () => worker(queue)));
      if (controller.signal.aborted) return;
      setOffers(dedupeOffers(collected));
      setStatus(failed ? 'Some catalogue checks failed. Retry to refresh; missing prices stay unquoted.' : 'Catalogue sample checked. Prices and stock may change; staff confirms the final list.');
    }
    read().catch(error => {
      if (controller.signal.aborted) return;
      console.error('[occasion planner] catalogue sample failed', error);
      setStatus('Catalogue pricing could not load. Retry to refresh; quantities are unaffected.');
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, retry, budget, tierKey, enabled]);
  return { offers, status, retry: () => { SAMPLE_CACHE.clear(); setRetry(value => value + 1); } };
}
