---
name: homepage-positioning
description: Homepage rewritten around the three offerings (Core, DrinksHarbour, websites); remaining open items listed.
type: task
status: done
created: 2026-12-04
completed: 2026-12-04
---

> **Superseded 2026-12-08** by [homepage-leads.md](homepage-leads.md): the homepage now leads with Core.

# Align homepage with three-offering positioning

Source of truth: [context/company.md](../context/company.md).

## Done (2026-12-04)

`src/app/page.tsx` now has, in order:

1. Hero — "One workspace. Every channel." / parent technology company.
2. `#offerings` — three cards: Core (behind the scenes), DrinksHarbour (marketplace),
   Websites (your brand).
3. `#core` — six functional areas + workspace examples.
4. `#drinksharbour` — shopper / vendor / operator roles; vendor software credited to Core.
5. `#websites` — site types, management, optional Core connection.
6. `#how-it-works` — five-step retailer example + ownership split.

Nav: Core / DrinksHarbour / Websites / How it works (last hidden ≤760px).
Page metadata in `src/app/layout.tsx` updated. Old studio/capabilities/ventures
sections and their CSS removed.

Verified: `tsc --noEmit` and `next build` pass; checked at 1440px and 375px in the
browser (no horizontal overflow).

## Open follow-ups

- ~~No contact route~~ — done 2026-12-04: `#contact` section with
  `mailto:contact@arcetrix.com`; header "Contact us" and footer link point to it
  (footer email hidden ≤520px). Confirm that mailbox is live before deploying.
- No Core sign-up / log-in link yet. Add once a Core URL exists.
- `pnpm typecheck` / `pnpm build` crash in pnpm's dependency-status check on this
  machine; run `./node_modules/.bin/tsc --noEmit` and `./node_modules/.bin/next build`
  directly until that is fixed.
