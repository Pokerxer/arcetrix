# Storefront market (country · language · currency)

Spec + owner decisions: `docs/superpowers/specs/RESUME-storefront-country-language-currency.md`.
Server side: `server/services/markets/storefront.js` (+ README rule 10).

## Rules

1. **Flag off = Nigeria exactly as before.** `INTERNATIONAL_MARKETS_ENABLED` (platform env,
   server-only) gates everything. Off: no header menu, `cookies()` never read, no
   `x-dh-market` header sent, `<html lang="en-NG">`, legacy price formatters.
2. **Choice = cookies** `dh_market` + `dh_lang`, written by the menu, read server-side by
   `server.ts` (`getStorefrontPreference`, React-cached per request). Not a URL prefix.
3. **Market travels as `x-dh-market`.** Server fetches: `await withServerMarket(init)`.
   Browser fetches: `shoppingHeaders()` (already adds it) or `clientMarketHeaders()`.
   Nigeria sends nothing extra.
4. **Prices are converted for display** (see below). Components keep their old formatter
   as `legacy` and call `useMarket().formatPrice(amount, legacy, fromCurrency)`.
5. **Strings:** `useMarket().t(key)`; keys in `src/i18n/messages.ts` (English verbatim from
   the JSX). `it.ts` / `de.ts` are DRAFT and need native review. Legal text is never here.
6. **Checkout is closed for non-Nigerian markets** (no payment provider; pilot checkout is
   retailer-owned and not built) — the checkout page shows a notice instead.

## Files

| File | One job |
|---|---|
| `market.ts` | Types, cookie names, pick market/language, `marketHeaders` (pure) |
| `money.ts` | Format an amount in the market's currency + locale; convert; `sumInCurrency` |
| `lineCurrency.ts` | `cartLineCurrency(item)` — a cart line's currency (missing = NGN) |
| `../../components/Cart/useCartDisplayTotals.ts` | Cart subtotal/savings converted per line before summing |
| `server.ts` | Read the preference on the server; `withServerMarket` |
| `client.ts` | Read/save the choice in the browser; `clientMarketHeaders` |
| `../../context/MarketContext.tsx` | `useMarket()` → `t`, `formatPrice`, `symbol`, market list |
| `../../components/Header/MarketSwitcher*.tsx` | The header menu |

Tests: `node --test src/lib/market/market.test.mjs src/i18n/translate.test.mjs`,
`./node_modules/.bin/vitest run --config vitest.market.config.ts`.

## Currency conversion (2026-12-17, owner decision: convert with a live FX API)

- `/api/storefront-markets` returns `fx` (units per 1 NGN). `useMarket().formatPrice(amount, legacy, from)`
  converts `from` → market currency; `from` defaults to the market's own currency (a retailer price).
- Pass the data's currency wherever it is known (`rawCurrency` in the card, `offer.currency` in AdvertisedPrice,
  `size.currency` on the product page, `cartLineCurrency(item)` for cart lines).
- Sums of mixed-currency amounts go through `useMarket().convertSum(lines)` (null = a rate is missing).
- No rate → shown in its own currency (e.g. "NGN 50,000"), never relabelled. Nigeria: legacy output, untouched.
- Display only — checkout is blocked outside Nigeria and never charges a converted amount.
