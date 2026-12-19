// Server components only (next/headers fails in a client bundle on its own).
import { cache } from 'react';
import { cookies } from 'next/headers';
import { API_URL } from '@/lib/api';
import {
  LANG_COOKIE, LEGACY_PREFERENCE, MARKET_COOKIE, marketHeaders, normaliseFx,
  normaliseMarkets, pickLanguage, pickMarket,
  type StorefrontPreference,
} from './market.ts';

/** Platform flag. Off (default): no menu and `cookies()` is never read, so Nigerian pages stay static. */
export function storefrontMarketsEnabled(): boolean {
  return process.env.INTERNATIONAL_MARKETS_ENABLED === 'true';
}

async function fetchMarkets() {
  try {
    const res = await fetch(`${API_URL}/api/storefront-markets`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    if (!res.ok) return { markets: normaliseMarkets([]), fx: null };
    const body = await res.json();
    return { markets: normaliseMarkets(body?.data?.markets), fx: normaliseFx(body?.data?.fx) };
  } catch {
    return { markets: normaliseMarkets([]), fx: null };
  }
}

/** The shopper's market + language for this request (server components only). */
export const getStorefrontPreference = cache(async (): Promise<StorefrontPreference> => {
  if (!storefrontMarketsEnabled()) return LEGACY_PREFERENCE;
  const [{ markets, fx }, jar] = await Promise.all([fetchMarkets(), cookies()]);
  const market = pickMarket(jar.get(MARKET_COOKIE)?.value, markets);
  return { enabled: true, markets, market, lang: pickLanguage(jar.get(LANG_COOKIE)?.value, market), fx };
});

/** Headers for a server-side API fetch: adds `x-dh-market` only for a chosen non-Nigerian market. */
export async function serverMarketHeaders(existing?: HeadersInit): Promise<Headers> {
  if (!storefrontMarketsEnabled()) return new Headers(existing);
  const { market } = await getStorefrontPreference();
  return marketHeaders(market.id, existing);
}

/**
 * `init` for a server-side storefront fetch. Flag off or Nigeria: returned untouched (same
 * request and cache behaviour as before). Another market: adds `x-dh-market` and skips the
 * shared data cache, so one market's listing can never be served to another.
 */
export async function withServerMarket<T extends RequestInit & { next?: unknown }>(init: T = {} as T): Promise<T> {
  if (!storefrontMarketsEnabled()) return init;
  const { market } = await getStorefrontPreference();
  if (market.id === 'NG') return init;
  const { next: _next, ...rest } = init;
  return { ...rest, headers: marketHeaders(market.id, init.headers), cache: 'no-store' } as T;
}
