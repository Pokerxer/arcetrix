import { localeTag, type FxRates, type Lang, type StorefrontMarket } from './market.ts';

// Formats an amount that is ALREADY in the market's currency. Use convertMoney first for an
// amount in another currency. Naira keeps whole units like the rest of the storefront.
export function formatMarketMoney(amount: number, market: StorefrontMarket, lang: Lang): string {
  const whole = market.currency === 'NGN';
  return new Intl.NumberFormat(localeTag(lang, market), {
    style: 'currency',
    currency: market.currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

/** Currency symbol as the shopper will see it, e.g. "£" or "CHF". */
export function currencySymbol(market: StorefrontMarket, lang: Lang): string {
  const part = new Intl.NumberFormat(localeTag(lang, market), { style: 'currency', currency: market.currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part?.value || market.currency;
}

/**
 * `amount` in `from` converted to `to` with live display rates (NGN base), or null when a
 * rate is missing. Display only: checkout always charges the retailer's own currency.
 */
export function convertMoney(amount: number, from: string, to: string, fx: FxRates | null): number | null {
  if (!Number.isFinite(amount)) return null;
  if (from === to) return amount;
  const rFrom = fx?.rates[from];
  const rTo = fx?.rates[to];
  if (!rFrom || !rTo) return null;
  return (amount / rFrom) * rTo;
}

/** Formats `amount` (in `currency`) in that currency, for when no rate is available. */
export function formatInCurrency(amount: number, currency: string, market: StorefrontMarket, lang: Lang): string {
  return formatMarketMoney(amount, { ...market, currency }, lang);
}

/**
 * Sum of `lines` (each in its own currency) expressed in `to`, or null when any line has no
 * rate — a cart mixing naira and pounds must never add the raw numbers together.
 */
export function sumInCurrency(lines: { amount: number; currency: string }[], to: string, fx: FxRates | null): number | null {
  let total = 0;
  for (const line of lines) {
    const converted = convertMoney(line.amount, line.currency, to, fx);
    if (converted === null) return null;
    total += converted;
  }
  return total;
}
