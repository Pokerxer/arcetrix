---
name: Shop filter sidebar IA
description: Shop filter sidebar information architecture + facet data hygiene (audit item 8) implemented 2026-12-05, uncommitted.
type: project
---

**Status (2026-12-05):** implemented, uncommitted, verified (see below). RESUME
file with the design: `docs/superpowers/specs/RESUME-shop-filter-sidebar-ia.md`.

What changed and why it matters for the next agent:

- **Filter taxonomy lives in one data layer:**
  `client/apps/platform/src/components/Shop/filters/filterTaxonomy.ts`.
  Labels, duplicate collapse, beverage-only exclusion and parent grouping are
  normalized there ONCE from the `/api/products/filter-options` payload — never
  re-derive labels in JSX. The endpoint (`server/controllers/product.controller.js`,
  `getProductFilterOptions`) now also returns category `type` and subCategory
  `parent {slug,name}` (additive; nothing else changed shape).
- **Deduped facet values carry `aliases` (canonical → member slugs) and `fold`
  (member → canonical).** State holds canonical values; `Shop/index.tsx`
  expands to member slugs when writing `?category=`/`?subcategory=`/`?brand=`
  (the server matches those exactly) and folds URL members back on read
  (`readShopFilters(params, bounds, { fold })`). Subcategory values also work
  canonical-only thanks to the server's prefix rule. `filterQuery.ts` has an
  inline fold helper so `node --test` keeps working (no extension-less TS
  import chains).
- **Live facet numbers after hygiene (Atlas, 2026-12-05):** 42 → 38 categories
  in 7 parent groups (Spirits, Wine, Champagne & Sparkling, Beer & Cider,
  Liqueurs & RTDs, Soft Drinks & Mixers, Bar Extras & Gifts); 238 → 229
  subcategories (excluded: vape kits, nuts, biscuits, chocolates, bath & body,
  kitchen & dining orphans; collapsed: `blended-malt-scotch(-1)`,
  `prestige-cuvee(-1)`); 347 brands A–Z (+ `#` for non-letter names).
- **Sidebar IA:** `FilterSidebar.tsx` is now a thin orchestrator; sections live
  in `filters/` (CategoryFilterTree, PriceFilterSection, AvailabilitySection,
  MoreFiltersSection, VolumeSection, SidebarChrome, filterCounts). Primary
  groups: Availability (In stock + delivery destination state), Category
  (group → category → subcategory, progressive disclosure, groups with applied
  selections auto-open), Bottle size, Price, Brands (A–Z + search-within).
  Everything else (Origin, ABV, Flavour, Rating, On sale) is collapsed under
  "More filters" (default closed).
- **New URL state:** `inStock=false` = include out-of-stock (`FilterState.
  inStockOnly`, default true; noindexed via page.tsx `isNoIndexFilter`). The
  old contract ("inStock is always pinned true") is replaced — searchQuery.test.mjs
  documents the new contract. Deals view + legacy fallback (no facet taxonomy,
  e.g. outages) keep the old flat sidebar sections.
- **Counts:** per-facet tallies are folded through the taxonomy so collapsed
  variants sum into the canonical value.
- **Verified:** `npm run type:check` ✓; `npm run lint` 0 errors (51 pre-existing
  warnings); `npm run test:shop` 154 passed / 9 failed — the 9 are the known
  pre-existing ProcurementContext + ShopClient.personalization environment
  failures; node tests (shop-behavior, searchQuery, shop-engagement) ✓;
  `node --test __tests__/platformBeverageGate.mongo.test.js` 19/19 ✓.
- Do NOT re-render sidebar labels from slugs — use `facetTaxonomy.labels`.
