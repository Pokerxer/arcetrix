# Customer Experience & Conversion Audit — fix program (Dec 2026)

Umbrella record for the 12-issue CX/conversion audit fix program. One subagent per
issue, run in waves; all changes were left uncommitted in the working tree and
verified together. Detailed per-issue notes live in the sibling docs listed below.

## Verification state at close (2026-12-05)

- `client/apps/platform`: `type:check` clean · lint 0 errors (51 pre-existing warnings)
  · `test:shop` 173/173 · `test:search` 13/13 · `test:banner` 19/19
- `client/packages/commerce-core`: 67/67
- `server`: full suite with local replica sets up (`venuePhase0` :29127,
  `peerTest` :27029, CI-equivalent flags) — **5,751 pass / 0 fail / 28 skipped**
- `POST /api/shipping/estimate` added to the routeGuardCoverage PUBLIC_ALLOWLIST
  (public pre-checkout pricing, read-only over public-safe projections, rate-limited).
- `vitest.shop.setup.ts` added: the shop jsdom env has no `localStorage` global
  (pre-existing breakage); an in-memory Storage polyfill un-crashed 9 tests.

## Issue → agent → outcome

| # | Issue | Outcome (key files) |
|---|---|---|
| 1 | Variant price/default size | `commerce-core` `size-volume.ts`/`advertised-price.ts`/`default-variant.ts`; PDP defaults to median-volume in-stock size (or `isDefault` flag); "From ₦8,200 · 20cl" on cards/search/wishlist/recs; `?size=` deep links; per-size photos. See `advertised-price-consistency.md` |
| 2 | Interstate delivery | `POST /api/shipping/estimate` (public): weight/dimension/destination pricing, doorstep vs park-pickup options, same-state tenant preference; Lagos 2×70cl cart ₦20,000 → ₦7,000/₦2,500. See `interstate-delivery-pricing.md` |
| 3 | Free-delivery messaging | `src/lib/promoCopy.ts` single source (first-order perk ₦50k sign-in + standing ₦2M FCT/₦10M); thresholds server-backed via `GET /api/shipping/first-order-perk`; USD leftovers removed |
| 4 | Mobile homepage | Hero never-clips at 360px (desktop unchanged), mobile brand wordmark, floating buttons 48px + route-hidden on cart/checkout, category chips under hero, inactive Flash Sale renders nothing, honest first-order banner. See `mobile-homepage-audit-items.md` |
| 5 | Search navigation | Single-tap → close dialog → push product; query restored on Back (history marker + popstate); essentials-first rows; producer/cask/audio clutter removed; 7 new nav tests. See `Modal/SearchResultRow.tsx` |
| 6 | Product page hierarchy | Purchase block: seller pill → size chips → `DeliveryEstimate` (new, calls estimate endpoint) → qty + Add to cart; wholesale caps ≤24 or under collapsed "Buying in bulk?"; everything else below the fold |
| 7 | Bundle pricing | Server stamps public-safe `purchasableOffer` on rec cards; BoughtTogether: no dashes, unpriced add-ons unselected+disabled, base line = selected size, accurate total, variant-accurate add-to-cart; 14 tests |
| 8 | Filters | Server facets + `filters/filterTaxonomy.ts`: 7 parent groups, progressive disclosure, label hygiene + dedupe, beverage-only enforcement, A–Z brands, priority order (in-stock/size/price/delivery/brand), advanced collapsed; `?inStock=`. See `shop-filter-sidebar-ia.md` |
| 9 | Cart reliability | `idle→loading→loaded` state machine (no empty-cart flash, incl. guest path bug fixed), drawer containment (`dvh` fallback), dead-click fix, sticky mobile checkout bar, focus trap. See `Cart/` components |
| 10 | Checkout/payment | OPay gated by real availability probe; pay button disabled until server-confirmed delivery quote; `checkoutAmountGuard` re-prices every charge path (OPay/Korapay/wallet/gift card) to-the-kobo pre-charge; ETA above pay button; guest address draft + LGA cascade; concrete returns copy. See `checkout-reliability-audit-item-10.md` |
| 11 | Trust at purchase | `Detail/TrustStrip.tsx`: every claim backed (real seller, /authenticity-guarantee, /returns terms, delivery promise, real payment providers, verified-purchase count from `?verified=true` — never fabricated). See `pdp-trust-strip.md` |
| 12 | Journey simplification | Primary nav = Shop/Categories/Deals/Delivery/Track Order; occasions/gifting/business into "More"; homepage secondary features below the fold; nothing deleted. See `navigation-ia-shopping-first.md` |

## Subsequent checkout and trust work (2026-12-05)

- The product and cart pages estimate doorstep delivery for the selected variants. Checkout outside FCT quotes parcels from those sellers, rechecks the fee before payment, and recomputes it at order creation. Checkout returns without a parcel quote retain their previous fee handling.
- Checkout and public delivery copy show destination-specific dates. Free delivery uses the same arrival estimate as paid delivery. Collection-point pricing remains informational while fulfilment is pending.
- The product trust strip shows the average rating for verified purchases —
  sourced from `verifiedPurchaseSummary` on the public
  `GET /api/products/:id/reviews` response (verified-only slice of the same
  approved-review aggregation; re-aggregated every read, so deletes and
  moderation recompute it with no schema field or backfill). Overall review
  summaries still include all approved reviews. Tests:
  `server/__tests__/verifiedPurchaseSummary.mongo.test.js`.

## Public payload pricing hygiene (2026-12-05)

The public product pipelines computed each size's price from a full internal
pricing object and emitted it verbatim — cost basis and revenue economics
published to anonymous visitors. Fixed with an allowlist, not a blocklist:

- `product.service.js` now has `publicSizePricing()` (`PUBLIC_PRICING_FIELDS`,
  defined beside the pre-existing `CARD_PRICING` card projection). Every
  pricing object the 7 public pipelines emit is wrapped in it. Kept: retail
  `websitePrice`, `originalWebsitePrice`, `displayPrice`, `formattedPrice`,
  `compareAtPrice`, `currency`, `currencySymbol`, and the storefront pack-rate
  trio `packUnitPrice`/`packThreshold`/`packSavingsPct`. Stripped:
  `costPrice`, `sellingPrice`, `tenantPrice`, `baseSellingPrice`,
  `platformCostPrice`, `platformMargin`, `wholesalePrice`,
  `packPlatformCostPrice`, `revenueModel`, `revenueModels`,
  `markupPercentage`, `commissionPercentage`, `sellingPriceMarkupPercentage`,
  `packMarkupPercentage`, `packCommissionPercentage`, `packRateMinUnits`,
  `markupPct`, `commissionPct`, `platformMarkupPct`, `packMarkupPct`,
  `packCommissionPct`, and the per-size override economics
  (`sellingPriceMarkupOverridePct`, `commissionPriceOverride`,
  `platformMarkupOverridePct`, `packCommissionPriceOverride`,
  `packPlatformMarkupOverridePct`).
- The vendor blocks on those payloads no longer carry `tenant.revenueModel`;
  product-level `pricingInfo.revenueModels` was removed on all 7 surfaces.
  `cardPricing` (the `fields=card` projection) now delegates to the same
  allowlist — its old blanket "keep anything starting with pack" pass-through
  used to re-leak `packPlatformCostPrice`/`packMarkupPct`/`packCommissionPct`.
- Surfaces fixed: `GET /api/products` (getAllProducts), `/search`
  (searchProducts), `/trending` (getTrendingProducts), `/new-arrivals`
  (getNewArrivals), `/bestsellers` (getBestsellers), `/products/slug/:slug`
  (getProductBySlug), `/products/:id/related` (enrichRelatedProducts — the PDP
  rails; merchandising's bought-together related-fallback inherits the fix).
  Also verified clean: `/products/:id` (getProductById →
  `processProductForDisplay`, retail priceRange/sizes only), `/featured`
  (getFeaturedProducts, same helper), `/suggestions` (names only), seasonal
  (`select('name slug type images abv tenantCount')`), `/products/:id/availability`
  (tenant retail `sellingPrice` only — retail data, left as is).
- Internal consumers keep working: server code reads only
  `pricing.websitePrice`/`currency` off these payloads
  (`selectShoppingOffer`, proximity ranking, flash-sale helpers, chatbot —
  chatbot's `pricing?.sellingPrice` fallback now just yields 0 when the
  retail price is absent, which is the honest answer for a public surface).
- Client needed no changes: commerce-core `advertisedPriceOf` and every card
  rail read only the retained retail fields; `ProductType` already declared
  the public shape. `getTrendingProductsSummary`/`ByCategory` have no public
  route (internal only).
- Tests: `server/__tests__/relatedPublicPayload.test.js` — deep key-walk over
  the related and shop-list payloads failing on ANY forbidden key anywhere
  (fixtures carry every economics field); `relatedProductsPricing.test.js`
  and `productListPricing.test.js` now pin `'platformCostPrice' in pricing`
  as false instead of asserting the internal cost.


## Guest order tracking (audit item 12 leftover, closed 2026-12-05)

`POST /api/orders/track` (public, rate-limited 8/15min per IP, reference +
checkout contact, one constant failure message, strict public-safe projection,
audited without storing the contact), a guest form + status panel on
`/order-tracking` when signed out, and a "Track this order" `?ref=` deep link
on the guest order-confirmation page. Allowlisted in routeGuardCoverage
PUBLIC_ALLOWLIST with justification. See `guest-order-tracking.md`.

## Form UX friction pass (2026-12-05, subagent)

Storefront conversion forms hardened against the audit friction list (mobile
keyboards, autofill, inline validation, focus-on-fail, busy submit copy,
password/OTP semantics) — semantics and behaviour only, no restyling.

- **Checkout** (`src/app/checkout/page.tsx`): per-field validators at module
  scope (`FIELD_VALIDATORS`) drive both submit and blur validation; errors
  clear only when the field becomes valid; failed submit focuses (and scrolls
  to) the first invalid field. Specific messages ("Enter the phone number you
  used at checkout…"). `Field` gained `autoComplete` (given-name/family-name/
  email/tel/postal-code), `inputMode` (tel on phone, numeric on postal code),
  labelled `(optional)` marker, id/aria-invalid/aria-describedby wiring with
  `role="alert"` error lines. State/LGA selects got ids, labels, blur checks.
  Gift-card code input is now a labelled input with error wiring. Error
  banner is `role="alert"`. Payment gating, totals, and DeliveryOptionPicker
  untouched.
- **Shared `AddressAutocomplete`** (`client/packages/isomorphic-core/.../delivery-address-autocomplete.tsx`):
  additive `id` + `onBlur` props; input gets aria-invalid/aria-describedby and
  the error line gets an id + `role="alert"`. `autoComplete="off"` kept
  intentionally (Google Places dropdown would fight browser address autofill).
- **Login**: email format check on blur (only when non-empty), inline
  aria-wired errors, focus first invalid on failed submit, server banner
  `role="alert"`.
- **Register**: module-scope `FIELD_VALIDATORS` (reuses commerce-core
  validators; note they return `string | null` → `?? undefined`), blur
  validation, clear-when-valid (password edits re-check confirmPassword),
  focus-first-invalid, `role="alert"/"status"` banners, autocomplete
  given-name/family-name/bday, `inputMode` on email/tel.
- **Forgot-password / Reset-password**: validation moved from the top banner
  to inline field errors with blur checks and focus-on-fail; banner now
  server/success only (`role` set). Reset-password keeps server-rule parity
  via a shared `validatePassword` helper; empty-confirm still blocks submit.
- **Verify-email / MFA-challenge**: ids + htmlFor, `autoComplete="email"` /
  `"one-time-code"`, inline field errors with focus-first-invalid, error
  lines `role="alert"` + aria-describedby.
- **Order-tracking trio** (signed-in page, `GuestTracking`, `TrackingLookup`):
  already compliant (dynamic inputMode, aria, role="alert", busy copy) — no
  changes.
- **Submit buttons**: all already named the action ("Pay ₦X", "Sign In") with
  spinner busy states — untouched.

Verification: platform `type:check` clean; lint 0 errors / 51 pre-existing
warnings; `vitest.shipments` 19/19; `test:shop` 191/191. Left uncommitted.

## Storefront empty/loading/error state pass (2026-12-05, subagent)

Every shopper-facing state got an action, a placeholder, or a retry — state
design only, no restyling. Verified: `type:check` clean, lint 0 errors
(51 pre-existing warnings), `test:shop` 191/191, `test:search` 13/13, and the
node harnesses for touched dirs (`compare-helpers`, Modal `quickview-offer` /
`search-keyboard` / `search-price`, Detail `purchase-flow` /
`purchase-quantity` / `variant-gallery` / `OrderWhatsAppButton`, Shop
`shop-behavior` / `shop-engagement` / `shop-render` / `OnSaleHighlight`,
`shop/searchQuery`) all 0 fail. Left uncommitted.

- **Canonical add-to-cart feedback:** shop surfaces open the cart drawer
  (`addToCart → openModalCart`) — product cards, PDP, BoughtTogether,
  ModalWishlist, ModalQuickview, /compare already did; the /wishlist page
  (single add and Add All) was aligned onto it. Cart-embedded merchandising
  keeps the drawer/row open by design: `CartCrossSellStrip` quick-add now
  flips its own button to "Added ✓" for ~1.6 s, `DrinkKit`/`useAddSuggestedOffers`
  keep their inline status line. Search has no quick-add (rows navigate).
- **Empty states with actions:** wishlist page gained secondary
  "Browse whiskies / browse wine" category links; ModalCompare empty state
  gained a `/categories/whiskey` link; RecentlyViewed empty history now shows a
  compact "Nothing viewed yet → Browse the shop" panel instead of rendering
  nothing. /my-account/orders and the cart drawer empty states were already
  complete — untouched.
- **Loading skeletons:** `BoughtTogether` and `CartCrossSellStrip` hold their
  grid footprint with CartSkeleton-language placeholders while the batched
  merchandising fetch resolves (hidden-after-fail, as before);
  `SimilarToCompare` on /compare got card-shaped skeletons;
  RecentlyViewed's existing skeleton got `motion-safe:` prefixes.
- **Error states with retry:** wishlist page distinguishes failed server load
  (`WishlistContext` now exposes `serverError`; the silent `catch {}` used to
  fake "Your wishlist is empty") with Try Again + Browse; RecentlyViewed shows
  a retry panel when its history fetch fails and localStorage is empty;
  /my-account overview no longer shows "No orders yet" when the orders fetch
  fails (`ordersError` + Try Again); SimilarToCompare gets a retry strip.
- **NGN formatting:** unified display surfaces onto commerce-core
  `formatNaira` (`₦` + Math.round + en-NG): /wishlist page, ModalWishlist,
  /compare (dropped the legacy `currency_symbol` localStorage read),
  RecentlyViewed (dropped en-US 2-decimal + symbol plumbing), /cart page,
  order-confirmation (summary, line totals, cash-on-delivery copy),
  BoughtTogether, CartCrossSellStrip, ShopClient hot-deals row, my-account
  overview. Stored amounts / order-pipeline rounding untouched.
- **Deliberately untouched:** Home1 legacy rails (unrendered), ProductOffers
  rails (self-hide when no offer resolves — skeletons would promise rows that
  legitimately don't exist), DeliveryTopUp (checkout page), checkout, search
  dialog internals, filters sidebar, PDP Detail internals, RelatedProducts
  (server-fed, no client fetch). Chatbot's `≈₦…toLocaleString()` and vendors
  page `formatNairaCompact` remain local-formatter leftovers.

## Search robustness pass (audit item 5 leftover, closed 2026-12-05)

The audit's "test spelling mistakes, partial names and common Nigerian product
names" was not systematically covered. Now it is — against the real engine, no
DB: `server/__tests__/helpers/searchRobustnessFixture.js` simulates the public
search retrieval predicate (buildExpandedTextQuery + the brand-clause
resolution) over a catalog fixture whose names come from the real seed data
(seed.js, seed-brands.js, seed-sale-products.js, catalog-taxonomy-products.js).
The SAME fixture runs in both suites:

- `server/__tests__/searchRobustness.test.js` (node:test) — canonical matrix.
- `client/apps/platform/src/components/Modal/search-robustness.test.tsx`
  (part of `npm run test:search`) — same matrix + row-render pins.

Verified 2026-12-05: `test:search` 27/27 · platform `type:check` clean ·
lint 0 errors (51 pre-existing warnings) · `test:shop` 191/191 ·
server search suites (`searchRobustness`, `semanticSearch.textQuery`,
`catalogueSmartSearch`, `brandSearch`, `searchFilter.helper`,
`subproduct.searchRegex`, `searchOutOfStock`, `marketplaceSearchProximity`,
`productCatalogueVisibility`) 68/68 · `purchase-flow.test.cjs` 2/2 ·
`search-price.test.mjs` 4/4.

Findings and fixes (all minimal, reusing the existing engine):

- Typos found nothing on the storefront: `buildExpandedTextQuery` was literal
  substring only. The bounded fuzzy name pattern (`catalogueNamePattern`,
  word-start anchored single-edit variants) was moved from
  `catalogue-search-ranking.js` into `semanticSearch.service.js` (single
  definition; ranking re-exports it, import paths preserved) and is appended
  as a NAME-field-only clause. Fixes "jameon", "johny walker", "don perion".
- 2–3-edit misspellings a bounded edit distance cannot reach get brand-typo
  aliases in the SYNONYMS dictionary: `jameon`, `henseny`, `henessey`,
  `johny`, `don perion`. Fixes "henseny"/"henessey" → Hennessy.
- Run-together words ("seamoss" → "Sea Moss") get space-optional split
  variants (`sea[\s-]*moss`, both halves ≥3 letters) inside the same pattern.
- `wordScore` in catalogue-search-ranking.js now allows 2 edits from 6 letters
  (was 7), capped by the existing 30% ratio — fixes "perion" → "perignon" and
  "johnny" → "johnnie" in the staff catalogue-search ranking.
- Pass without changes: partials ("jam", "hen"), truncation ("vos"), Nigerian
  names in the real catalog ("maltina", "star beer", "smirnoff ice"), accent
  folding ("moet"), empty/whitespace/special-character queries (return null,
  never throw).
- Documented miss: the real catalog holds NO Chivita, Fayrouz, Seamoss, Voss
  or "Origin" product (checked seed.js/seed-brands.js/seed-sale-products.js +
  catalog-taxonomy-products.js). They are kept as clearly-labelled AUDIT-ONLY
  engine fixtures to pin the query forms; if these brands are ever stocked the
  queries already work. "henseny" (3 edits, 37.5% > the 30% ratio cap) is
  retrieved via the alias, not by loosening the cap — no unrelated product is
  dragged in (pinned by a negative test).
- Known noise, accepted: "don perion" also surfaces Moët & Chandon because
  "don" is a substring of "Chandon" — a legitimate literal match the engine
  must keep for short-token recall; Dom Pérignon (the audit target) surfaces
  too.

## Tenant-storefront `?size=` preselection (audit item 5 leftover, closed 2026-12-05)

`Product/Detail` resolved `linkedOffer` (the `?size=`/`?seller=` deep-link
pick) only when `marketplaceOffers` was true, so the preselection fired on the
marketplace but silently fell back to the default bottle on tenant storefronts
— even though search rows deep-link `?size=` there too. The gate is removed:
the deep-link pick and the "suggested seller or size is unavailable" notice now
work on every surface the PDP renders on. `marketplaceOffers` still gates only
the marketplace-only merchandising blocks (seller pill, SizeUpgrade,
PremiumOffer, GiftOffer, pack-upgrade impression). Tenant isolation unchanged:
the offer is looked up inside `purchasableOffers(productData)`, whose payload
is tenant-scoped by construction. Pinned by a new test in
`src/components/Product/Detail/purchase-flow.test.cjs` (loader extracted into
`makeDetailLoader`/`makeDom`, shared by both tests).

## Second fix wave — 2026-12-05 (same session, follow-up program)

Nine more agents closed every deferred leftover and added UX polish. Outcomes:

- **Price surfaces** (A1): compare page/tray, OnSaleHighlight, vendor store cards
  wired to `AdvertisedPrice`; server stamps `advertised` for vendor stores via
  `server/utils/advertisedStorePrice.js` (7 tests).
- **Delivery engine completion** (A2): weight-based fee is now authoritative for
  marketplace orders at order write (`services/delivery/parcelFlow.js`,
  `parcelOrderFee.test.js` 7/7); legacy zone floor kept as minimum;
  `checkoutAmountGuard` aligned to the parcel pipeline; checkout renders
  doorstep vs park-pickup radio options (`DeliveryOptionPicker`) with pickup
  points and self-healing fallback; pay-button gating unchanged.
- **Guest order tracking** (A3): `POST /api/orders/track` (allowlisted) + guest
  form on /order-tracking + confirmation handoff. Anti-enumeration posture is
  test-asserted; see `guest-order-tracking.md`.
- **Verified-only rating** (A4): read-time `verifiedPurchaseSummary` aggregation
  mirroring the overall summary helper (2 mongo tests); TrustStrip line now
  internally consistent, never fabricated.
- **Public payload pricing hygiene** (A5): `publicSizePricing()` allowlist
  stripped 26 internal economics fields deep across 7 public product surfaces;
  `relatedPublicPayload.test.js` pins it with a deep forbidden-key walk;
  AGENTS.md Workstream B updated.
- **Form UX** (B2): checkout + login/register/forgot/reset/verify/MFA got
  mobile keyboards, autocomplete attrs, blur validation with clear-when-valid,
  focus-first-invalid on failed submit, `role=alert` error wiring, specific
  error copy. Payment gating untouched.
- **States & feedback** (B3): empty states with actions, height-stable
  skeletons (bundle rail, cart cross-sell, compare similar), retry cards for
  failed loads (wishlist/orders/recently-viewed — the silent-catch "wishlist is
  empty" bug fixed), canonical add-to-cart feedback (drawer opens; in-drawer
  quick-adds flip "Added ✓"), `formatNaira` unified, USD-era
  `currency_symbol` localStorage read dropped.
- **Search robustness** (B1): typo/partial/colloquialism matrix over the real
  engine (`searchRobustness.test.js`, 27/27 total search suite): 1-edit name
  pattern, brand-typo aliases, space-optional split variants, ranking edit
  budget 2 from 6 letters; `?size=` preselection now works on tenant
  storefronts too; equal-priced variants pinned without "From".

### Closing verification (2026-12-05, after wave 2)

- `client/apps/platform`: typecheck clean · lint 0 errors (51 pre-existing
  warnings) · shop 192/192 · search 27/27 · banner 19/19 · venue 14/14 ·
  shipments 19/19 (vitest.shipments.config.ts)
- `commerce-core`: 70/70
- `server` full suite (local `venuePhase0` + `peerTest` replica sets,
  CI-equivalent flags): **5,811 pass / 0 fail / 28 skipped**

### Flight-element key warning (post-wave fix, 2026-12-05)

React 19 dev warning "Each child in a list should have a unique key prop …
passed a child from HomeWelcomeBack": `HomeWelcomeBack` (async server
component) passes `intro={<WelcomeBackIntro />}` to `RecommendedForYou`. The
element crosses the RSC flight boundary serialized with `key: null` (verified
in the dev payload: `["$","$L2df",null,{},…]`), so when RecommendedForYou's
client render places it among its statically authored children, it arrives
keyless. Statically authored elements get implicit keys only in same-pass
client renders, which is why an isolated client-side render test could not
reproduce it. Fix: the three `intro` render sites in
`Shop/RecommendedForYou.tsx` wrap the prop in
`<React.Fragment key="rfu-intro">` — created client-side, DOM-identical, and
safe for any future flight-born intro. Guard test:
`src/components/Shop/recommended-for-you-intro.test.tsx`.

## Occasions conversion audit (2026-12-05, occasions-domain subagent)

Four conversion-lens fixes, left uncommitted; details in
`client/apps/platform/src/components/Occasions/README.md` § "Occasion
conversion audit pass — 5 December 2026":

- Review-finish cart branch dead-end removed (all lines blocked → the agent
  request form mounts immediately).
- `useOccasionCart` stock-check pool catches worker throws (was: unhandled
  rejection + endless "Checking…" spinner; now the row goes to our team).
- Occasion request form's sign-in link returns to the current page (an /events
  plan used to redirect to /occasions and lose its wizard scope).
- EstimateSidebar mobile sheet: non-modal dialog semantics (focus in, Escape,
  focus back; `aria-modal` dropped).

Verification: occasions.test.cjs 19/19 (+4 new), chat 16/16, lib 188/188,
corporate/gifting/house-parties/catalogueOffers/events green; platform
typecheck clean, lint 0 errors (51 pre-existing warnings), test:shop 192/192.
Server untouched (all occasion routes auth-gated + rate-limited).

## December 13 continuation

- The mobile hero fits existing campaign artwork during slide motion and keeps the configured desktop treatment. The automatic chat invitation runs only on desktop discovery routes. At 360px the storefront had no horizontal overflow and Ask AI opened the chat panel.
- The full cart validates price and stock when saved items arrive. Product and cart delivery previews use the selected offer and delivery area. The local same-day estimate requires the server cutoff verdict and exclusively local fulfilment.
- Checkout refreshes a stale zone fallback fee if road pricing becomes available. Wallet is selected only when a confirmed balance covers an eligible whole-naira quote. Checkout displays kobo when present and routes those totals to a supported hosted method. The carrier booking path checks the reviewed account credential before reserving funds.
- The focused server run passed 114 tests, plus two MongoDB carrier checks. Storefront checks passed 214 shop, 28 search and 19 banner tests. TypeScript passed and lint reported zero errors and 50 warnings. [December 13 issue assignments and checks](../superpowers/specs/RESUME-cx-conversion-followups.md#december-13-follow-up).

## Known follow-ups

- The [December 13 follow-up](../superpowers/specs/RESUME-cx-conversion-followups.md#december-13-follow-up) records the fixes and checks for mobile banner fitting, the floating AI invitation, cart hydration, and delivery and checkout follow-ups.
- Collection-point checkout needs confirmed fulfilment locations and an order workflow for park collection.
- Home1 legacy cards (NewArrivals/BestSellers/Trending/TabFeatures) are unrendered
  legacy code, untouched.
- Payments reality: marketplace checkout runs Korapay + Stripe (+OPay when
  available); Paystack is ERM-subscription/venue-deposit only — platform docs
  describing "Paystack throughout" should be updated when convenient.
