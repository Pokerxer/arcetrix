---
name: odoo-insights
description: Patterns taken from a review of odoo.com (2026-12-08) and how each was applied to the Arcetrix site.
type: task
status: done
created: 2026-12-08
---

# Odoo review → Arcetrix site improvements

Reviewed odoo.com home, /pricing, /app/inventory and /industries on 2026-12-08.
We take the **patterns**, never their branding, copy, claims or visual style. Arcetrix
keeps its own red theme ([theme.md](../context/theme.md)) and the "no unverified
figures" rule ([site-structure.md](../context/site-structure.md)).

## What Odoo does well

| # | Pattern on odoo.com | Why it works |
|---|---|---|
| 1 | Hero carries a **price anchor** next to the CTA ("…/month for ALL apps") | Answers "what will it cost?" before the visitor scrolls |
| 2 | Hero has **two paths**: self-serve start + "Meet an advisor" | Serves both the DIY buyer and the cautious one |
| 3 | An **icon grid of every app** directly under the hero, each tile clickable | Shows breadth in one glance; every tile is a doorway |
| 4 | App pages end with **"One need, one app. Expand as you grow"**: related apps and *how* they connect | Turns a single-feature visit into an integrated-suite pitch |
| 5 | Pricing states **what every plan includes** (support, hosting, maintenance, no hidden costs) | Removes the "what's extra?" doubt |
| 6 | Closing CTA repeats reassurance (instant access, no card) | Lowers the last-step friction |
| 7 | Industries directory grouped by sector | Self-identification |

Not taken: savings calculator (needs competitor prices we can't verify), user counts and
testimonials (we have no verified figures), "Imagine without" toggle (gimmick), open-source
and AI claims (not true of Core).

## Applied (2026-12-08)

| Pattern | Where | Source of truth |
|---|---|---|
| 1, 2 | Homepage hero: "Core from ₦15,000/month · 14-day trial" note under the CTAs; secondary CTA → "Book a Core demo" | `CORE_PLANS`, `CORE_TRIAL_DAYS` in `src/content/core.ts` (computed, not typed) |
| 3 | Homepage `#modules`: all 19 Core modules as icon tiles, colour-keyed by group, each linking to its feature-page anchor | `CORE_MODULES` / `CORE_GROUPS`; component `src/components/landing/ModuleGrid.tsx` |
| 4 | Each `/core/features/{group}/` page: "Connected across Core" — modules from other groups and how they connect | `CORE_CONNECTIONS` in `core.ts`; each line restates a module description already published |
| 5 | `/pricing/#core`: "Every Core plan includes" list | `CORE_PLAN_INCLUDES` in `core.ts`; each item restates the Core FAQ |
| 7 | Already covered by `/solutions/` (four workflows). No change. | — |

Pattern 8, the **handwritten display font** (odoo.com sets h1/h2 in Caveat 700), was added on 2026-12-08 at the user's request. See the "Display font" section of [theme.md](../context/theme.md). It was browser-checked at 1024px and 375px with no sideways scroll, and the policy, checkout and 404 pages stay plain.

Pattern 6 was not applied: whether a trial needs a payment card is not confirmed.

## Verification (2026-12-08)

- `npm run typecheck` passes. `npm run build` passes, and all routes prerender. `npm run test:checkout` reports 7 passed.
- Checked the prerendered HTML in `.next/server/app/`. The new copy appears on `/`, all four
  `/core/features/*` pages and `/pricing/`.
- Checked in the browser on 2026-12-08, using `npm start -- -p 3010` from a terminal tab, at 1024px and 375px. Pages checked: the homepage hero note (pale pink on red), the module grid (4 columns, then 1 column, tiles 56px tall), "Connected across Core" on `/core/features/stock/`, and `/pricing/#core`. No page scrolls sideways. All 19 tile links resolve to a `#module-*` anchor.
- Fix made during the check: the "Every Core plan includes" box now uses the pricing tokens (`--price-tint`, `--price-rule`, `--price-muted`), so it matches the billing box beneath it.
- Uncommitted.

## All apps page (2026-12-08)

`/core/apps/` (`src/app/core/apps/page.tsx` + `apps.module.css`) copies the layout of odoo.com/page/all-apps. It has a handwritten h1 with one phrase under `.marker`, one section per `CORE_GROUPS` group, and a 2-column card grid (1 column under 600px) of every `CORE_MODULES` entry. Each card shows the icon, name and tagline and links to `/core/features/{group}/#module-{id}`. The page closes with a band CTA showing the "from" price and trial, plus "Compare Core plans" and "Request a Core demo" buttons. Group sections fade in through `Reveal`, which respects reduced motion. The page adds no new claims.

- Linked from the `/core` feature directory ("See all 19 apps on one page"), the homepage module grid ("See all apps"), `sitemap.ts` and `tests/site-smoke.mjs`. Canonical is `/core/apps/`.
- Fix found during the check: in `core-marketing.module.css`, `.primaryInverse` and `.secondaryGhost` lost to `.page .primary/.secondary`, so band CTAs rendered red-on-red. They are now prefixed with `.page`. This also changes the `/core` hero and the feature-page band buttons to white/ghost, as intended.
- Typecheck, build and test:checkout (7 tests) pass. Browser-checked at 1024px and 375px: no sideways scroll, all links at least 44px tall, 19 cards. Uncommitted.
