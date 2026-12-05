import assert from "node:assert/strict";
import { test } from "node:test";
import { WEBSITE_PLANS } from "../src/content/website-pricing.ts";

test("website deposits are fixed at half the agreed build price", () => {
  assert.deepEqual(
    WEBSITE_PLANS.map(({ id, buildPriceNgn, depositNgn, monthlyNgn }) => [
      id,
      buildPriceNgn,
      depositNgn,
      monthlyNgn,
    ]),
    [
      ["brand-site", 450_000, 225_000, 45_000],
      ["showroom", 750_000, 375_000, 75_000],
      ["online-store", 1_200_000, 600_000, 120_000],
    ],
  );
});
