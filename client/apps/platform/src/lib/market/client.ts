// Browser-side access to the shopper's market choice (cookies written by the header menu).
import { LANG_COOKIE, MARKET_COOKIE, marketHeaders, type Lang } from './market.ts';

const ONE_YEAR = 60 * 60 * 24 * 365;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

/** The chosen market id, or null (Nigeria / never chosen / server render). */
export function clientMarketId(): string | null {
  const id = readCookie(MARKET_COOKIE);
  return id && id !== 'NG' ? id : null;
}

/** Headers for a browser fetch to the API, with `x-dh-market` when a non-Nigerian market is chosen. */
export function clientMarketHeaders(existing?: HeadersInit): Headers {
  return marketHeaders(clientMarketId(), existing);
}

/**
 * Saves the choice and reloads, so server-rendered prices, products and text all switch
 * together (the cart, search and location contexts re-read on load).
 */
export function saveMarketChoice(marketId: string, lang: Lang, reload: () => void = () => window.location.reload()): void {
  const attrs = `; path=/; max-age=${ONE_YEAR}; SameSite=Lax`;
  document.cookie = `${MARKET_COOKIE}=${encodeURIComponent(marketId)}${attrs}`;
  document.cookie = `${LANG_COOKIE}=${encodeURIComponent(lang)}${attrs}`;
  reload();
}
