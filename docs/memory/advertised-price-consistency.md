# Advertised-price consistency (audit 2026-12-04)

**Issue (Critical):** "Jameson Original — inconsistent price presentation."

- Search/ad surfaces showed ₦8,200 with NO bottle size displayed.
- The product page defaulted to the 450cl bottle at ₦172,000, even though the
  page labels 70cl as the standard size. Sizes: 20cl ₦8,200 / 70cl ₦26,000 /
  450cl ₦172,000. A shopper clicking an ₦8,200 ad saw a price 21× higher, and
  the photo could be the wrong bottle.

## The two rules (single definitions, both sides import them)

### 1. Page default variant = the standard bottle

`commerce-core` `pickDefaultSizeFrom` (client/packages/commerce-core/src/default-variant.ts),
in order:

1. an in-stock size-variant flagged `isDefault` (server `Size.isDefault`), else
2. the in-stock size closest to the **median volume** (ties → the **lower**
   volume) — the mid/standard bottle, never the largest or most expensive one;
   rows without any usable volume fall back to the first row (old behaviour).

A deliberate copy of this rule lives in `commerce-core/src/cart-line.ts`
(`standardSize`, node-run module) and in
`server/services/marketplaceProximity.js` (`standardSize`, CommonJS). The three
copies must stay in step — `cart-line.test.mjs` pins cart-line to
`pickDefaultSizeFrom`.

`selectShoppingOffer` (marketplaceProximity.js) now picks the standard size
when no `isDefault` flag exists, so `shoppingOffer.sizeId` — which drives the
PDP preselect, the JSON-LD Offer price and the card representative price —
lands on 70cl for Jameson, not on the first listed row.

### 2. Advertised price = the lowest purchasable price, beside its bottle

`commerce-core` `advertisedPriceOf` (src/advertised-price.ts): lowest purchasable
(`stock > 0`, not `out_of_stock`) variant price across `availableAt`;
`isFrom` when the purchasable variants differ in price. Every advertised-price
surface renders via the shared primitive
`client/apps/platform/src/components/beverage/AdvertisedPrice.tsx`:

- variants differ in price → "From ₦8,200 · 20cl"
- variants price the same → "₦26,000 · 70cl"
- unknown size → "₦26,000" (never invents a size); unknown price → renders nothing.

### 3. The click keeps its promise

When variants differ in price, card/search/merchandising links carry
`?size=<sizeId>`; `app/product/[slug]/page.tsx` builds `preferredOffer` from
`size` **alone** (seller param optional) and `Product/Detail` preselects that
bottle. The card quick-add resolves the advertised bottle via
`resolveCartLine({ size: advertised.sizeLabel })`, so the cart holds the bottle
whose price the card showed.

### 4. Per-size photos

Already supported end-to-end: the slug endpoint projects
`image/imageScope/colorName/optionName` per size and `resolveVariantGallery`
puts the selected variant's photo first. The bug was only the default size.

## Wired surfaces (as of this fix)

ProductCard (grid + list), ModalSearch rows (`search-price.ts` +
`SearchResultRow`), ShopClient hot-deals row, RecentlyViewed, ModalWishlist,
wishlist page, BoughtTogether, CartCrossSellStrip, PDP sponsored up-sell list,
and merchandising recommendations (server stamps
`advertisedSize: { sizeId, sizeLabel, isFrom }` on every card in
`merchandising.service.js#stampAdvertisedSizes`).

Leftover close-out (2026-12-05):

- `Shop/OnSaleHighlight.tsx` — wired to `advertisedPriceOf` + the shared
  primitive; OFF badge/strikethrough now belong to the advertised bottle, and
  the card deep-links `?size=`. Pinned by
  `src/components/Shop/OnSaleHighlight.test.cjs`.
- `/compare` — the price row (and its "differences only" text and best-price
  ranking), the mobile card header and the SimilarToCompare rail all render via
  the primitive; the table shows the size beside the price (no deep link), the
  similar rail deep-links `?size=` off the related payload's per-size pricing.
- `Modal/ModalCompare.tsx` — tray rows render via the primitive.
- Vendor storefronts (`/vendors/[slug]`) — the `/api/stores/:slug` payload has
  per-size pricing projected away, so the controller stamps an `advertised`
  offer server-side from the SAME searchProducts payload that produced
  `priceRange` (`server/utils/advertisedStorePrice.js`, a deliberate CommonJS
  copy of `advertisedPriceOf`; node-tested in
  `server/__tests__/advertisedStorePrice.test.js`). The card renders
  "From ₦min · <size>" (the old "₦min – ₦max" range is gone) and deep-links
  `?size=`.
- Tenant storefront PDPs (2026-12-05, audit item 5 leftover): the `?size=`
  deep-link preselection is no longer marketplace-gated — `Product/Detail`
  resolves the linked offer on every surface (`linkedOffer` reads
  `preferredOffer` without the `marketplaceOffers` flag), and the
  "suggested seller or size is unavailable" notice shows there too.
  Pinned by the tenant test in `purchase-flow.test.cjs`.

## Deliberately NOT changed (left for follow-up)

- Home1 bespoke cards (NewArrivals, BestSellers, TrendingProduct, TabFeatures,
  FeaturedProductInfo) still show a bare price with no size qualifier — they
  are unrendered legacy code (no imports anywhere in the app); FlashSaleCard
  and FeaturedDeals were already wired earlier.
- Occasions/weddings planning pickers (ExtraShopPicker, CatalogueBottleSearch)
  already show size-beside-price from their own payloads and are planning
  tools, not purchasable cards — untouched.
- ModalQuickview shows the selected size's own price (size-bound UI, like the
  PDP purchase block) — untouched.
- `useMerchandising.cardPrice` precedence unchanged; merchandising cards get
  size labels only via the `advertisedSize` stamp.

## Tests

- `commerce-core`: `npm test` (default-variant + advertised-price + cart-line
  sync tests). Run with `node --experimental-strip-types`.
- `search-price.test.mjs` (node:test, covers the modal price/size/deep-link
  shape — including equal-priced variants needing no "From") and the vitest
  suites `npm run test:shop` / `npm run test:search`. The search-robustness
  vitest file re-pins the price↔bottle binding through the real
  `SearchResultRow`.
- `src/components/Shop/OnSaleHighlight.test.cjs` (node:test, renders the real
  rail with the real `advertisedPriceOf`).
- `src/components/Product/Detail/purchase-flow.test.cjs` (node:test): the
  marketplace deep-link flow plus the tenant-storefront `?size=`
  preselection.
- Server: `node --test server/__tests__/marketplaceProximity.test.js
  server/__tests__/merchandising.test.js
  server/__tests__/advertisedStorePrice.test.js`.
