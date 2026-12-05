# Brief — homepage agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/company.md`, `context/site-structure.md`, `context/theme.md`, `context/hero-design.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** — the installed Next.js (v16) has breaking changes (app router conventions, metadata, Image, Link). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/page.tsx`
- `src/components/landing/home.module.css`
- `src/components/landing/landing.module.css` — **additive edits only** (append new classes; never change or delete an existing rule: `/drinksharbour/` and `/solutions/` render with this file and their agents can't edit it)
- `src/content/offerings.ts` — copy edits only; facts, names, prices (none present), links stay as-is
- Hero files `src/components/HeroArt.tsx`, `hero-art.module.css`, `hero-layout.ts` — only if a hero tweak is genuinely needed; layout values live in `hero-layout.ts` only; **do not change `TONES` colors or the hero concept**

## Goal

Turn the homepage from "correct" into "convincing" while keeping the approved hero. The hero ("One workspace. Every channel." + 3D diagram) stays. Everything after it must earn belief.

## Design goals

1. **Proof section ("See it working")** — after `#offerings`, add a section that surfaces real evidence: the masked Core screenshots already in `public/core/screenshots/` (pick 3–4, e.g. `inventory.png`, `pos.png`, `invoice.png`, `reports.png`) with short captions explaining the workflow each supports, linking to `/core/features/` and `/drinksharbour/`. Captions describe what the screen does — no metrics, no testimonials.
2. **`#how-it-works` upgrade** — replace the bare `<dl>` with a visual three-channel timeline/diagram: counter → own website → DrinksHarbour → Core, using the existing token vocabulary. Reuse the retailer example copy (two shops + warehouse) already on the page.
3. **"Find your workflow" upgrade** — make the four `BUSINESS_SOLUTIONS` links scannable cards (icon + name + outcome), consistent with the offering cards above them.
4. **Hierarchy** — alternate section rhythms (glass cards / ruled lists / bento) so the page isn't one typographic texture; keep `aria-labelledby` + heading structure intact; keep `main#main`.
5. **Offerings cards** — keep the featured red Core card; tighten card interiors if it helps scanning (no content changes beyond `offerings.ts` copy edits).
6. **Closing CTA** — keep one primary CTA (`/contact/`); secondary "View pricing" stays secondary.

## Rules (all mandatory — full list in `tasks/ceo-design-plan.md §4`)

- Theme: Core-red palette fixed; components read tokens (`--ink`, `--accent`, `--line`, `--muted`, …), never hard-coded colors. New dark sections wrap in `.band`; don't invent dark colors.
- WCAG AA contrast; ≥44px targets; one primary CTA per screen; reduced-motion (`prefers-reduced-motion`) support for anything that moves; no readable text under 12px.
- Copy ownership: Core = behind the scenes; DrinksHarbour = marketplace brand; website = client's brand. Never call Core "DrinksHarbour software"; never frame Core as beverage-only. No invented testimonials, customer counts, uptime or numbers.
- TS strict, no `any`. Keep files under ~300 lines — extract components to `src/components/landing/` if `page.tsx` grows (import from `page.tsx`).
- Don't edit `globals.css`, `site-chrome.*`, or any file another agent owns.

## Verify

`npm run typecheck` — must pass; report the result in your completion note. Manually re-check markup: skip target, headings, alt text, anchor targets (`#offerings`, `#how-it-works`, contact `interest=` links still work for `tests/site-smoke.mjs` — read `tests/site-smoke.mjs` before renaming anything; **do not rename existing ids/anchors** the smoke test depends on).
