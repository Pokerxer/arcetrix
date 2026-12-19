import { CORE_PLANS } from "@/content/core";
import { CORE_PRICES_USD, WEBSITE_PRICES_USD, formatUsdList } from "@/content/international-pricing";
import { WEBSITE_PLANS, formatNaira } from "@/content/website-pricing";
import { RegionPrice } from "@/components/region/RegionPrice";

export const paidPlans = CORE_PLANS.flatMap(({ name, priceMonthly }) => {
  const usd = CORE_PRICES_USD[name];
  return usd == null || priceMonthly == null ? [] : [{ name, usd, ngn: priceMonthly }];
});

export const websiteCosts = WEBSITE_PLANS.map(({ id, name, buildPriceNgn, monthlyNgn }) => ({
  name,
  build: { usd: WEBSITE_PRICES_USD[id].build, ngn: buildPriceNgn },
  care: { usd: WEBSITE_PRICES_USD[id].monthly, ngn: monthlyNgn },
}));

export function PriceRange({ item }: { item: "core" | "build" | "care" }) {
  const prices = item === "core" ? paidPlans : websiteCosts.map(plan => plan[item]);
  function range(key: "usd" | "ngn", format: (amount: number) => string) {
    const amounts = prices.map(price => price[key]);
    return `${format(Math.min(...amounts))}–${format(Math.max(...amounts))}`;
  }
  return <RegionPrice intl={range("usd", formatUsdList)} ng={range("ngn", formatNaira)} />;
}
