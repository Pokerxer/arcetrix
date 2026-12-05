# Mobile homepage audit — items 1–7 (2026-12-05)

Storefront `client/apps/platform`. Design language preserved — layout/priority
fixes only, no redesign. All changes uncommitted on top of other agents' work.

## What changed

1. **Hero never clips at 360px** (`Banner/HeroBanner.tsx`, fallback in
   `app/page.tsx`): frame is `aspect-[2/1] min-h-[280px]` so a narrow viewport
   gets vertical room; mobile type steps down (`text-2xl` title, `text-sm`
   description, smaller badge/CTA) with `line-clamp-4`/`line-clamp-3`
   safety clamps; dots moved to `bottom-3 sm:bottom-8`; arrows hug the edges
   (`left-1.5 sm:left-4`). sm+ output is unchanged.
2. **Mobile header brand** (`Header/Header.tsx`, `HeaderLogo.tsx`): the
   wordmark is visible at every width — `w-24 sm:w-28 lg:w-36 xl:w-40` —
   instead of `hidden lg:block`; search shrinks around it. Tenant logos get a
   mobile height step (`h-8 md:h-10 lg:h-12`).
3. **Floating buttons** (`WhatsApp/WhatsAppButton.tsx`,
   `Chatbot/ChatLauncher.tsx`): 48px mobile tap target (WhatsApp), `left-3`/
   `right-3` mobile insets, safe-area inset kept, focus rings added, and BOTH
   launchers hide on `/cart`, `/checkout`, `/invoice`, `/my-account/pay` where
   the persistent checkout bar / cart drawer sit at z-[60]. Launchers stay
   z-[45]/z-[55] elsewhere.
4. **Category chips under the hero** — new `Home1/HomeCategoryChips.tsx`
   (server component, Suspense-wrapped in `app/page.tsx` right after
   `HomeHero`): Whisky, Wine, Champagne, Soft drinks. Links resolve from the
   live catalog (`/categories/<slug>`); on API failure they fall back to
   `/shop?category=<key>` so the section never renders empty. Icons from the
   shared `lib/category-icons.ts` map.
5. **Inactive Flash Sale collapses**: `Home1/HomeFlashSale.tsx` no longer
   passes `showEmptyState` — FlashSale renders nothing when the (date-
   validated) sale filter comes back empty, instead of occupying space with
   the "No active flash sales" strip. `FlashSaleEmpty.tsx` is untouched and
   still serves flash-only callers.
6. **AdvertisedPrice wired on the homepage cards** (`Home1/FlashSaleCard.tsx`,
   `Home1/FeaturedDeals.tsx` DealProductCard): price row now uses the shared
   `beverage/AdvertisedPrice` primitive + `advertisedPriceOf` (lowest
   purchasable price beside its bottle), and card links carry
   `?size=<sizeId>` when variants differ in price, per
   `docs/memory/advertised-price-consistency.md`. NewArrivals/BestSellers/
   TrendingProduct/TabFeatures are legacy and not rendered on the homepage —
   left untouched.
7. **First-order copy states the real condition on mobile**
   (`Banner/FirstOrderPerkBanner.tsx`): below sm the bar shows
   "First order? Free delivery over ₦<server minSubtotal>" (threshold from the
   API verdict via `formatNaira`, never hard-coded) plus the Sign in CTA;
   sm+ keeps headline — detail.

## Verification

- `npm run type:check` clean; `npm run lint` 0 errors (51 pre-existing
  warnings; only the pre-existing FeaturedDeals exhaustive-deps warning
  touches a changed file).
- node --test: `Home1/FlashSale.test.cjs`, `Header/header-menu.test.cjs`,
  `Banner/product-layout-stability.test.cjs`, `Chatbot/ChatLauncher.test.cjs`,
  `home-engagement`, `representative-sale`, `flash-sale-data`,
  `chatInvitation` — all pass. Two harness notes: FlashSale.test.cjs needed
  the `@/components/beverage/AdvertisedPrice` alias; ChatLauncher.test.cjs's
  two WhatsApp assertions were red at HEAD (no `@/lib/whatsappClickTracking` /
  `next/navigation` resolution in its SSR harness) — harness now stubs both
  via `Module._load`, and the left-inset assertion was updated to the new
  intentional `left-3 sm:left-4`. Both now green.
- `npm run test:banner` 19/19. `npm run test:shop`: 122/131 with 9 failures in
  `ProcurementContext.test.tsx` + `ShopClient.personalization.test.tsx` —
  pre-existing, caused by other agents' uncommitted edits to `ShopClient.tsx`
  / `CartContext.tsx` (files untouched by this task).

## Follow-ups

- Home1 legacy cards (NewArrivals, BestSellers, TrendingProduct, TabFeatures)
  still show bare prices if anyone revives them.
- Hero banner trust pill still says generic "Free Delivery" (hidden on
  mobile; sm+ only) — candidates for DELIVERY_COPY wording later.
