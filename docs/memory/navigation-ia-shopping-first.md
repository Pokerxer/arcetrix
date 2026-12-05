# Navigation IA — shopping-first (audit item 12, 2026-12-05)

Storefront `client/apps/platform`. IA and prominence only — palette, type and
motion untouched; every route kept; nothing deleted. All changes uncommitted on
top of other agents' work (Shop filters agent owns `Shop/filters/*` +
`Shop/index.tsx` — 5 open type:check errors there are theirs, pre-existing).

## What changed

1. **Header primary nav leads with the buying journey** (`Header/Header.tsx`
   `navLinks`, main site only — tenant storefronts keep Shop/Menu/About/Contact):
   **Shop → Categories → Deals → Delivery → Track Order.** `Delivery` points at
   `/shipping-info` ("Shipping & Delivery") because `/delivery` has no index
   page (only `/delivery/abuja`, `/delivery/lagos`). "Sale" relabelled "Deals"
   (`/deals`, keeps the red `sale` pill).
2. **Secondary destinations live in a "More" dropdown** (renamed from "Browse",
   `Header/HeaderNav.tsx`, now a two-column `w-[26rem]` panel): Occasions,
   Send a gift, Weddings, Parties, For Business, Venues, Brands, New Arrivals,
   Vendors. Blog/About were never in the header and keep footer prominence
   (`Footer/Footer.tsx` Company links). `isPrimaryNavLink` still treats `/shop`,
   `sale:`, `primary:` as primary; all dropdown links keep Escape/outside-click/
   navigation-close behaviour and focus-visible rings.
3. **Mobile mirrors the hierarchy** (`Header/MobileMenu.tsx`): primary items
   Home/Shop/Categories/Deals/Delivery/Track Order straight in the Navigation
   list; the secondary set collapses into the renamed "More" disclosure. New
   `NAV_ICONS` keys for Categories/Deals/Delivery/Track Order (Deals keeps the
   legacy "Sale" key). "Track Order" removed from `SUPPORT_LINKS` (now a primary
   item — no duplicate).
4. **Homepage: shopping story first** (`app/page.tsx`): hero → category chips →
   trust row → Welcome-back rails → Flash sale (renders nothing when inactive)
   → More deals → HomeSections catalog rails. **Below the shopping story, in
   order:** `OccasionHomeLinks` (occasions/gifting), `HomeTasteHelp` (AI taste
   helper), `CommerceDiscovery` (discovery links). Components unchanged, only
   reordered; marketplace gating (`!slug`) preserved. Mobile priority order from
   `docs/memory/mobile-homepage-audit-items.md` still holds (rails → sale →
   deals before any secondary section).
5. **Floating buttons untouched** (`WhatsApp/WhatsAppButton.tsx`,
   `Chatbot/ChatLauncher.tsx`): 48px targets, cart/checkout/invoice/pay route
   hiding, z-[45]/z-[55] below the z-[60] checkout surfaces — kept as-is; they
   no longer compete with content.
6. **Journey signposting (verified, mostly pre-existing):** deliver-to
   (`ShoppingLocationControl`, header, main site), search (`HeaderSearch`, grows
   in the header row; bottom-nav search opens the modal), cart with count
   (desktop `HeaderActions`, mobile bottom nav + drawer tiles), checkout CTA in
   cart drawer/page (untouched surfaces). Order-tracking entry: primary nav +
   footer. **No guest tracking surface exists** — `/order-tracking` requires
   sign-in (guests are pointed at the checkout-device confirmation page).
   Deliberately not built (out of scope per audit instructions).
7. **Inactive promo sections:** none remaining ungated — Flash Sale collapses
   when inactive (item 5 of the mobile audit), `PlacementBanner` returns null
   without admin data, `FirstOrderPerkBanner` only shows claimable offers.

## Test harnesses

- `Header/header-menu.test.cjs`: added a second test asserting the journey
  order (Shop → Categories → Deals → Delivery → Track Order, all flagged
  primary — `/shop` is primary by rule), that occasion/business/brands/vendor
  lines carry no `primary:` flag, and that a rendered HeaderNav keeps journey
  links outside the disclosure and secondary ones inside it.
- `app/home-streaming.test.cjs`: fixed pre-existing red at HEAD — the item-4
  `HomeCategoryChips` import needed a mock; added
  `'@/components/Home1/HomeCategoryChips': { default: () => null }`.

## Verification

- `node --test`: header-menu (2), home-streaming (1), seo-crawl (11/12 — the
  one failure, "sitemap includes sellable brands…", cannot resolve
  `./promotions/promotions-data` and is pre-existing; `sitemap.ts` and
  `promotions-data.ts` are unmodified), seo-growth + FlashSale (41),
  CommerceModals + ChatLauncher + home-engagement (19). All green.
- `npm run type:check`: only 5 errors, all in the Shop-filters agent's
  in-flight files (`Shop/filters/*`, `Shop/index.tsx`,
  `FilterSidebar.test.tsx`). None in files touched here.
- `npm run lint`: 0 errors / 52 warnings (was 51 — the extra warning is in
  another agent's concurrent edit, not these files; eslint on every file
  touched here comes back clean).

## Follow-ups

- Procurement quick-action (`ProcurementCount`) stays in the header: it is a
  cart-like utility for signed-in B2B orgs, not a nav destination — revisit only
  if B2B prominence becomes a complaint.
- If a guest order-lookup API lands later, `/order-tracking`'s
  `TrackingLookup` is the place to hang it; the nav entry needs no change.
