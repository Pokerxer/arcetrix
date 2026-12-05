# Brief — solutions page agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/company.md`, `context/example-retailer-flow.md`, `context/site-structure.md`, `context/theme.md`, `tasks/company-journeys.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** (app router, Link, metadata). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/solutions/page.tsx`
- `src/content/business-solutions.ts`
- A new `src/components/landing/solutions.module.css` if you need page-specific styles. **Do not edit `landing.module.css`** — the homepage agent owns it.

## Goal

Four business types (retail, wholesale, showrooms, beverage) currently render as four identical typographic rows. Differentiate them and make each row end in an obvious next step.

## Design goals

1. **Hero jump list** — polish the four jump links into proper anchor cards (icon, name, outcome); keep `aria-label="Business types"` and `href={`#${id}`}` targets.
2. **Row rhythm** — alternate the four `solutionRow` blocks (e.g., media offset, varied column ratios, subtle token-based backgrounds) so each business type is scannable and distinct without changing the shared `landing.module.css` classes. Keep `id`, `aria-labelledby` and the `h2` per section.
3. **Steps** — give each `stepList` a consistent numbered treatment; the "In practice" example is the honest proof — style it as a highlighted callout (border-left accent exists; make it consistent).
4. **Content** — `business-solutions.ts` copy may be tightened but facts, `id`s (`retail`, `wholesale`, `showrooms`, `beverage` — homepage links to `/solutions/#${id}`), `href`s and `action` labels must stay. No invented customer stories; "In practice" examples stay hypothetical and clearly so.
5. **Closing CTA** — one primary (`/contact/`), secondary `/pricing/`.

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme fixed; tokens only; hero band stays `.band`. WCAG AA, 44px targets, one primary CTA per screen, reduced-motion support.
- Copy ownership split; never call Core "DrinksHarbour software"; beverage row references DrinksHarbour as marketplace brand.
- TS strict, no `any`; files under ~300 lines.
- Don't edit `globals.css`, `site-chrome.*`, `landing.module.css`, or any file another agent owns.

## Verify

`npm run typecheck` — must pass; report it. Confirm the four section ids still resolve from the homepage's `/solutions/#${id}` links and the hero jump list; read `tests/site-smoke.mjs` before touching any id.
