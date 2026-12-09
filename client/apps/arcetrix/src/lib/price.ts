/**
 * Display prices in US dollars at the current rate (owner decision, 2026-12-08).
 *
 * The amounts stay in naira in src/content/core.ts and src/content/website-pricing.ts,
 * because Core billing and the Kora deposit checkout charge naira. This file only
 * converts them for display. Pure functions, safe in client components; the rate itself
 * is fetched server-side by src/lib/fx.ts and passed down as `fx`.
 *
 * fx === null (rate service unreachable) → show naira instead of a guessed dollar figure.
 */
import { formatNaira } from "@/content/website-pricing";

export type Fx = {
  /** US dollars per one naira. */
  usdPerNgn: number;
  /** When the provider last updated the rate, e.g. "8 Dec 2026". */
  updated: string;
};

export function formatUsd(ngn: number, fx: Fx) {
  const usd = ngn * fx.usdPerNgn;
  const digits = usd < 100 ? 2 : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(usd);
}

/** A list price: "$10.00", or "₦15,000" when no rate is available. */
export function price(ngn: number, fx: Fx | null) {
  return fx ? formatUsd(ngn, fx) : formatNaira(ngn);
}

/** An amount actually charged: "$150.00 (₦225,000)", or "₦225,000" with no rate. */
export function charged(ngn: number, fx: Fx | null) {
  return fx ? `${formatUsd(ngn, fx)} (${formatNaira(ngn)})` : formatNaira(ngn);
}

/** The one-line explanation shown beside converted prices. */
export function fxNote(fx: Fx | null) {
  return fx
    ? `Prices in US dollars at today’s exchange rate (updated ${fx.updated}). Payment is charged in Nigerian naira, so the dollar figure can change with the rate.`
    : "Prices in Nigerian naira.";
}
