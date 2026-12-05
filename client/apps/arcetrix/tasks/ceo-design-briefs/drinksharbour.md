# Brief — drinksharbour page agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/drinksharbour.md`, `context/company.md`, `context/site-structure.md`, `context/theme.md`, `tasks/company-journeys.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** (app router, `next/image`, Link). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/drinksharbour/page.tsx`
- A new `src/components/landing/drinksharbour.module.css` if you need page-specific styles (create it; do **not** edit `landing.module.css` — the homepage agent owns it)

## Goal

The page routes three audiences correctly (shoppers → marketplace, vendor applicants → registration, order support → DrinksHarbour). Make each path land instantly and make the page feel designed rather than described.

## Design goals

1. **Hero** — keep the approved marketplace hero image (`/drinksharbour/marketplace-hero.webp`). Sharpen the two-audience split: primary CTA "Shop drinks" (external), secondary "Sell on DrinksHarbour" — make the secondary visually distinct so vendor applicants self-select without competing with the primary.
2. **Audience clarity** — restructure the body into two clearly labeled halves: *For shoppers* and *For vendors*, each with a scannable summary before its details. The existing "Buying through DrinksHarbour" cards and `#sell` vendor steps stay but should read as belonging to their audience.
3. **Vendor steps** — give the four Core steps a numbered timeline treatment (consistent with the site's `.steps` vocabulary), each ending in what the vendor actually does.
4. **FAQ** — keep `<details>` pattern; polish summary affordance (chevron/plus indicator, generous touch area).
5. **Copy** — marketplace brand = DrinksHarbour; vendor software = Arcetrix Core (never "DrinksHarbour software"). Keep all existing external destinations exactly: `https://www.drinksharbour.com`, `/shop`, `/contact`, `/vendors/register/apply`, `/contact/?interest=drinksharbour`, `/core/`. Age gate line ("18 or older") stays.

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme fixed; tokens only; hero band stays `.band`. WCAG AA, 44px targets, one primary CTA per screen, reduced-motion support.
- No invented imagery, marketplace screenshots, customer counts or testimonials. The hero image and copy stay honest.
- TS strict, no `any`; keep `page.tsx` under ~300 lines (extract components if needed).
- Don't edit `globals.css`, `site-chrome.*`, `landing.module.css`, or any file another agent owns.

## Verify

`npm run typecheck` — must pass; report it. Confirm external links intact and `id="sell"` anchor preserved (homepage links to `/drinksharbour/#sell`; smoke test may depend on destinations — read `tests/site-smoke.mjs` before touching ids).
