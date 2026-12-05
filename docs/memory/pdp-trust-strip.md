# PDP trust strip (audit item 11, 2026-12-05)

Storefront `client/apps/platform`. Adds purchase-decision reassurance directly
below the primary purchase block (under `PurchaseControls`, above the bulk
details disclosure). All claims link to pages that already existed; nothing new
was invented. Changes are uncommitted on top of other agents' work.

## What changed

- **`src/components/Product/Detail/TrustStrip.tsx`** (new, client component,
  ~140 lines): compact pill strip, six truthful points —
  1. `Sold by {sellerName} · approved seller` — seller identification comes
     from the selected offer (`Detail/index.tsx` passes
     `selectedVendor?.tenant.name`, same data SellerChoices renders). Plain
     text, no link; the seller switcher sits directly above it.
  2. `100% authentic — full guarantee terms` → `/authenticity-guarantee`
     (seller vetting, sourcing chain, Verified badge story).
  3. `Damaged, wrong or defective? Free pickup, replacement or refund` →
     `/returns` (24 h report window, free pickup, replacement or full refund,
     wrong-item eligibility). "Tampered" was deliberately dropped — the
     returns page lists seal-removed items as NOT eligible.
  4. `Delivery in 1–2 days · Abuja same-day options` → `/shipping-info`;
     wording from `@/lib/deliveryCopy` (`NATIONWIDE_DELIVERY_PROMISE`).
  5. `Secure payment — Korapay · Stripe` (+ `· OPay` when enabled) →
     `/faqs#payments`. Providers match the real checkout wiring
     (`app/checkout/page.tsx`): Korapay for card/bank transfer, Stripe for
     international cards, OPay gated by the same
     `GET /api/payments/opay/availability` probe checkout uses — the badge
     never shows OPay when the gateway is off. **Paystack is NOT claimed on
     the PDP** — it is only wired for ERM subscriptions and venue deposits,
     not marketplace checkout.
  6. `Support on WhatsApp 24/7` → `https://wa.me/${NEXT_PUBLIC_WHATSAPP_PHONE
     || '2347048004020'}` — same number and fallback the FAQ and returns pages
     publish; "24/7" backed by the FAQ page's support-hours copy.
- **Verified-purchase reviews line**: the component fetches the public
  `GET /api/products/:id/reviews?verified=true&limit=1` endpoint and shows
  `{pagination.total} verified-purchase reviews · {averageRating}★` as a
  button. `Review.isVerifiedPurchase` is server-set on review creation, the
  filter is server-side (`product.service.getProductReviews`), so the count is
  real. Hidden when the count is 0 or the request fails — the count is never
  invented. The star figure is the **verified-only average**
  (`data.verifiedPurchaseSummary.averageRating`), added on top of the reviews
  endpoint's existing approved-review aggregation: the `$group by rating`
  stage also sums `isVerifiedPurchase` and `buildRatingSummary` folds those
  counts into a second summary (average/total/distribution, verified only).
  No new schema field and no backfill — recompute-safe by construction because
  it re-aggregates on every read, so a deleted or re-moderated review zeroes
  or re-averages the figure immediately. Fall back to nothing, never the
  overall average: if the summary is missing the count renders without a star.
  See `verifiedPurchaseSummary.mongo.test.js` (create → average/count correct;
  delete/hidden → recompute) and `TrustStrip.test.tsx` (renders the
  verified-only figure, hides at 0/failed).
- **`src/components/Product/Detail/index.tsx`** (glue only): imports
  TrustStrip, mounts it after `<PurchaseControls>`, passes
  `productId`/`sellerName`/`averageRating`, and adds `viewReviews`
  (`setActiveTab('reviews')` + scroll to new `id="product-reviews"` on the tabs
  section). Purchase logic, DeliveryEstimate, BoughtTogether, SizeChoices,
  SellerChoices internals untouched.
- **`src/components/Product/Detail/TrustStrip.test.tsx`** (new): vitest + RTL,
  same pattern as `BoughtTogether.test.tsx` (explicit `afterEach(cleanup)`,
  `vi.stubGlobal('fetch')` routed by URL). Covers seller identification, the
  four policy hrefs + WhatsApp number/rel, verified count rendering + click
  wiring, hiding at count 0 / on failure, and OPay only-when-enabled.

## Verification

- `npx vitest run --config vitest.shop.config.ts src/components/Product/Detail`
  → 4 files, 43 tests passed (includes TrustStrip 7, BoughtTogether 14,
  DeliveryEstimate 8, description-audio 14).
- `node --test src/components/Product/Detail/purchase-flow.test.cjs
  src/components/Product/Detail/OrderWhatsAppButton.test.cjs` → 5 passed.
- `npm run type:check` → clean (the earlier Shop filters diagnostics were
  resolved by the filters agent in the same tree).
- `npm run lint` → 0 errors, 52 warnings, all pre-existing in unrelated files.
- `next typegen` regenerated `client/apps/platform/next-env.d.ts` as a side
  effect of type:check (auto-generated file).

No schema/backend change; no new assets; all pills reuse the zinc pill +
`focus-visible:ring-[#b20202]` patterns from SellerChoices/DeliveryEstimate.
