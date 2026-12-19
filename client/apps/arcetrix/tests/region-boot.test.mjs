import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { REGION_BOOT_SCRIPT } from "../src/components/region/region.ts";

/** Runs the boot script in a fake browser and returns the region it picked. */
function boot({ search = "", saved = null, cookie = "", timeZone = "Europe/London" } = {}) {
  const store = new Map(saved ? [["arcetrix-region", saved]] : []);
  const root = { dataset: {} };
  vm.runInNewContext(REGION_BOOT_SCRIPT, {
    document: { documentElement: root, cookie },
    location: { search },
    URLSearchParams,
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) },
  });
  return { region: root.dataset.region, saved: store.get("arcetrix-region") ?? null };
}

test("IP country decides when the visitor has not chosen", () => {
  assert.equal(boot({ cookie: "arcetrix-country=NG" }).region, "ng");
  assert.equal(boot({ cookie: "x=1; arcetrix-country=GB" }).region, "international");
});

test("IP country beats the time zone (Cameroon shares Africa/Lagos time)", () => {
  assert.equal(boot({ cookie: "arcetrix-country=CM", timeZone: "Africa/Lagos" }).region, "international");
  assert.equal(boot({ cookie: "arcetrix-country=NG", timeZone: "America/New_York" }).region, "ng");
});

test("a saved choice beats the IP country", () => {
  assert.equal(boot({ saved: "international", cookie: "arcetrix-country=NG" }).region, "international");
});

test("a ?region= link beats everything and is saved", () => {
  assert.deepEqual(boot({ search: "?region=ng", saved: "international", cookie: "arcetrix-country=US" }), { region: "ng", saved: "ng" });
});

test("without a cookie the time zone is the fallback, then international", () => {
  assert.equal(boot({ timeZone: "Africa/Lagos" }).region, "ng");
  assert.equal(boot().region, "international");
  assert.equal(boot({ search: "?region=bogus" }).region, "international");
});
