import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { WEBSITE_PLANS } from "../src/content/website-pricing.ts";
import {
  CORE_FROM_PRICE_USD,
  WEBSITE_PRICES_USD,
  missingInternationalPrices,
} from "../src/content/international-pricing.ts";

test("every Core plan, add-on and website package has an international price", () => {
  // core.ts pulls in react-icons, so read its plan and add-on names from source.
  const core = readFileSync(new URL("../src/content/core.ts", import.meta.url), "utf8");
  const section = (start, end) => core.slice(core.indexOf(start), core.indexOf(end, core.indexOf(start)));
  const names = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
  const plans = names(section("export const CORE_PLANS", "];"), /name: "([^"]+)",\s*priceMonthly/g);
  const addons = names(section("export const CORE_ADDONS", "];"), /name: "([^"]+)"/g);
  assert.ok(plans.length >= 6 && addons.length >= 2, "plan names found in core.ts");
  assert.deepEqual(missingInternationalPrices({ plans, addons, websites: WEBSITE_PLANS.map(({ id }) => id) }), []);
});

test("international website deposits are half the build price", () => {
  for (const [id, { build, deposit }] of Object.entries(WEBSITE_PRICES_USD)) {
    assert.equal(deposit * 2, build, id);
  }
});

test("the international from-price is the cheapest Core plan", () => {
  assert.equal(CORE_FROM_PRICE_USD, 19);
});

test("all international monthly rates, package fees and quote-only plans match the price list", async () => {
  const { CORE_PRICES_USD, CORE_ADDON_PRICES_USD, formatUsdList } = await import("../src/content/international-pricing.ts");
  assert.deepEqual(CORE_PRICES_USD, { Starter: 19, Growth: 39, Pro: 79, Enterprise: 139, Venue: 199, Custom: null });
  assert.deepEqual(CORE_ADDON_PRICES_USD, { "Extra shop": 19, "Extra warehouse": 29 });
  assert.deepEqual(WEBSITE_PLANS.map(({id}) => WEBSITE_PRICES_USD[id]), [
    { build: 990, deposit: 495, monthly: 69 },
    { build: 1990, deposit: 995, monthly: 129 },
    { build: 3490, deposit: 1745, monthly: 219 },
  ]);
  assert.equal(formatUsdList(1990), "US$1,990");
});

test("explicit price region works when a browser blocks local storage", async () => {
  const { runInNewContext } = await import("node:vm");
  const { REGION_BOOT_SCRIPT } = await import("../src/components/region/region.ts");
  for (const [query, zone, expected] of [["ng", "Europe/London", "ng"], ["international", "Africa/Lagos", "international"], ["", "Africa/Lagos", "ng"], ["invalid", "Europe/London", "international"]]) {
    const dataset = {};
    runInNewContext(REGION_BOOT_SCRIPT, {
      URLSearchParams, location: { search: "?region=" + query }, document: { documentElement: { dataset } },
      Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: zone }) }) },
      get localStorage() { throw new Error("blocked"); }
    });
    assert.equal(dataset.region, expected);
  }
});
