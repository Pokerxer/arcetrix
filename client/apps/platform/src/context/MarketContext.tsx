'use client';

// The shopper's storefront market + language, resolved on the server (lib/market/server.ts)
// and handed down from the root layout. Components use:
//   t(key)                     — shopping-path strings (i18n/messages.ts)
//   formatPrice(amount, legacy, from?) — `legacy(amount)` in Nigeria (byte-identical to before).
//       Elsewhere: `amount` is in `from` (default: the market's own currency, i.e. a retailer
//       price that needs no conversion); any other currency (naira) is converted with the
//       live display rates. No rate → shown in its own currency, never relabelled.
//   convert(amount, from) — the same conversion as a number (amount unchanged in Nigeria).
import React, { createContext, useContext, useMemo } from 'react';
import { LEGACY_PREFERENCE, type StorefrontPreference } from '@/lib/market/market';
import { convertMoney, currencySymbol, formatInCurrency, formatMarketMoney, sumInCurrency } from '@/lib/market/money';
import { translatorFor, type Translate } from '@/i18n/translate';

export interface MarketContextValue extends StorefrontPreference {
  /** True when a non-Nigerian market is active (prices are not naira). */
  international: boolean;
  t: Translate;
  formatPrice: (amount: number, legacy: (amount: number) => string, from?: string) => string;
  /** `amount` (in `from`) in the market's currency; unchanged in Nigeria or with no rate. */
  convert: (amount: number, from?: string) => number;
  /**
   * Sum of amounts that may each be in a different currency (cart lines), in the market's
   * currency. Nigeria: the plain sum. Null when a line has no rate (never adds raw numbers).
   */
  convertSum: (lines: { amount: number; currency?: string }[]) => number | null;
  /** True when `from` can be shown in the market's currency (same currency or a live rate). */
  canShow: (from?: string) => boolean;
  /** Market currency symbol, or `legacy` in Nigeria. */
  symbol: (legacy: string) => string;
}

function buildValue(pref: StorefrontPreference): MarketContextValue {
  const international = pref.enabled && pref.market.id !== 'NG';
  return {
    ...pref,
    international,
    t: translatorFor(pref.enabled ? pref.lang : 'en'),
    formatPrice: (amount, legacy, from) => {
      if (!international) return legacy(amount);
      const source = from || pref.market.currency;
      const converted = convertMoney(amount, source, pref.market.currency, pref.fx);
      return converted === null
        ? formatInCurrency(amount, source, pref.market, pref.lang)
        : formatMarketMoney(converted, pref.market, pref.lang);
    },
    convert: (amount, from) => {
      if (!international) return amount;
      return convertMoney(amount, from || pref.market.currency, pref.market.currency, pref.fx) ?? amount;
    },
    convertSum: (lines) => international
      ? sumInCurrency(lines.map((l) => ({ amount: l.amount, currency: l.currency || pref.market.currency })), pref.market.currency, pref.fx)
      : lines.reduce((sum, l) => sum + l.amount, 0),
    canShow: (from) => !international || convertMoney(1, from || pref.market.currency, pref.market.currency, pref.fx) !== null,
    symbol: (legacy) => (international ? currencySymbol(pref.market, pref.lang) : legacy),
  };
}

const MarketContext = createContext<MarketContextValue>(buildValue(LEGACY_PREFERENCE));

export function MarketProvider({ value, children }: { value: StorefrontPreference; children: React.ReactNode }) {
  const memo = useMemo(() => buildValue(value), [value]);
  return <MarketContext.Provider value={memo}>{children}</MarketContext.Provider>;
}

/** Outside a provider this answers like Nigeria with flags off. */
export function useMarket(): MarketContextValue {
  return useContext(MarketContext);
}
