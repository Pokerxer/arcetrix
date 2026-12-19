/**
 * International price book (USD list prices) — revised 2026-12-19.
 * Decision and benchmarks: tasks/global-positioning-and-pricing.md.
 *
 * These are fixed list prices for businesses outside Nigeria, invoiced in USD by Arcetrix
 * sales (no online international checkout yet). The Nigeria book stays in naira in
 * src/content/core.ts and src/content/website-pricing.ts, because Core billing and the
 * Kora deposit checkout charge those amounts. Keys match plan names / website plan ids.
 */

/** Core plan name → USD per month (null = by quote). */
export const CORE_PRICES_USD: Record<string, number | null> = {
  Starter: 19,
  Growth: 39,
  Pro: 79,
  Enterprise: 139,
  Venue: 199,
  Custom: null,
};

/** Core add-on name → USD per month. */
export const CORE_ADDON_PRICES_USD: Record<string, number> = {
  "Extra shop": 19,
  "Extra warehouse": 29,
};

// Standard scope is billed half at kickoff and half before launch.
function website(build: number, monthly: number) {
  return { build, deposit: build / 2, monthly };
}
export const WEBSITE_PRICES_USD: Record<string, { build: number; deposit: number; monthly: number }> = {
  "brand-site": website(990, 69),
  showroom: website(1990, 129),
  "online-store": website(3490, 219),
};

/** Lowest published international Core price, excluding custom quotes. */
export const CORE_FROM_PRICE_USD = Math.min(
  ...Object.values(CORE_PRICES_USD).flatMap((value) => (value === null ? [] : [value])),
);

/** Lowest international website build price. */
export const WEBSITE_FROM_PRICE_USD = Math.min(...Object.values(WEBSITE_PRICES_USD).map(({ build }) => build));

const dollars = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Distinguish US dollars from other dollar currencies on every page. */
export function formatUsdList(amount: number) {
  return `US$${dollars.format(amount)}`;
}

/**
 * Names in the naira book (core.ts / website-pricing.ts) that have no international price.
 * Takes the lists as arguments so this file imports nothing (tests run it under plain Node).
 */
export function missingInternationalPrices(core: { plans: string[]; addons: string[]; websites: string[] }) {
  return [
    ...core.plans.filter((name) => !(name in CORE_PRICES_USD)).map((name) => `core:${name}`),
    ...core.addons.filter((name) => !(name in CORE_ADDON_PRICES_USD)).map((name) => `addon:${name}`),
    ...core.websites.filter((id) => !(id in WEBSITE_PRICES_USD)).map((id) => `website:${id}`),
  ];
}
