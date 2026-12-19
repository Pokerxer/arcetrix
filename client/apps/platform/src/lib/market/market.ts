// Storefront market choice — pure helpers shared by server and client code.
// Rules: docs/superpowers/specs/RESUME-storefront-country-language-currency.md and
// ./README.md. Currency follows the market; nothing here converts money.

export type Lang = 'en' | 'it' | 'de';
export const LANGS: readonly Lang[] = ['en', 'it', 'de'];

/** Shape of `GET /api/storefront-markets` entries (server/services/markets/storefront.js). */
export interface StorefrontMarket {
  id: string;
  name: string;
  country: string;
  currency: string;
  defaultLocale: string;
  languages: Lang[];
  preview: boolean;
}

export interface StorefrontPreference {
  /** Platform flag INTERNATIONAL_MARKETS_ENABLED. Off: no menu, Nigeria exactly as before. */
  enabled: boolean;
  markets: StorefrontMarket[];
  market: StorefrontMarket;
  lang: Lang;
  /** Live display rates (units of each currency per 1 NGN), or null when unavailable. */
  fx: FxRates | null;
}

export interface FxRates {
  base: 'NGN';
  rates: Record<string, number>;
  fetchedAt: string;
  source: string;
}

export const MARKET_COOKIE = 'dh_market';
export const LANG_COOKIE = 'dh_lang';
export const MARKET_HEADER = 'x-dh-market';

export const LEGACY_NG: StorefrontMarket = Object.freeze({
  id: 'NG',
  name: 'Nigeria',
  country: 'NG',
  currency: 'NGN',
  defaultLocale: 'en-NG',
  languages: ['en'] as Lang[],
  preview: false,
});

export const LEGACY_PREFERENCE: StorefrontPreference = Object.freeze({
  enabled: false,
  markets: [LEGACY_NG],
  market: LEGACY_NG,
  lang: 'en' as Lang,
  fx: null,
});

function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

/** Keeps only well-formed entries from the API; Nigeria is always present and first. */
export function normaliseMarkets(raw: unknown): StorefrontMarket[] {
  const list = Array.isArray(raw) ? raw : [];
  const valid = list.filter((m): m is StorefrontMarket =>
    !!m && typeof m === 'object'
    && typeof (m as StorefrontMarket).id === 'string'
    && typeof (m as StorefrontMarket).name === 'string'
    && typeof (m as StorefrontMarket).currency === 'string'
    && typeof (m as StorefrontMarket).country === 'string'
    && Array.isArray((m as StorefrontMarket).languages))
    .map((m) => ({ ...m, languages: m.languages.filter(isLang), preview: m.preview === true }))
    .filter((m) => m.id !== 'NG');
  return [LEGACY_NG, ...valid];
}

/** The listed market for a cookie value, else Nigeria. */
export function pickMarket(raw: string | undefined | null, markets: StorefrontMarket[]): StorefrontMarket {
  const id = String(raw || '').trim().toUpperCase();
  return markets.find((m) => m.id === id) || LEGACY_NG;
}

/** A language the market offers, else English. */
export function pickLanguage(raw: string | undefined | null, market: StorefrontMarket): Lang {
  return isLang(raw) && market.languages.includes(raw) ? raw : 'en';
}

/** Adds `x-dh-market` for a non-Nigerian market; Nigeria sends exactly the headers it sent before. */
export function marketHeaders(marketId: string | null | undefined, existing?: HeadersInit): Headers {
  const headers = new Headers(existing);
  if (marketId && marketId !== 'NG') headers.set(MARKET_HEADER, marketId);
  else headers.delete(MARKET_HEADER);
  return headers;
}

/** BCP 47 tag for <html lang> and Intl: language + market country. */
export function localeTag(lang: Lang, market: StorefrontMarket): string {
  return `${lang}-${market.country}`;
}

/** Validated rates from the API body, or null. Every rate must be a positive number. */
export function normaliseFx(raw: unknown): FxRates | null {
  const r = raw as FxRates | null;
  if (!r || r.base !== 'NGN' || !r.rates || typeof r.rates !== 'object') return null;
  const rates: Record<string, number> = { NGN: 1 };
  for (const [code, v] of Object.entries(r.rates)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) rates[code] = v;
  }
  return { base: 'NGN', rates, fetchedAt: String(r.fetchedAt || ''), source: String(r.source || '') };
}
