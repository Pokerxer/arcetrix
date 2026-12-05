# Brief — core pages agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/arcetrix-core.md`, `context/company.md`, `context/site-structure.md`, `context/theme.md`, `tasks/core-launch.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** — the installed Next.js (v16) has breaking changes (app router, `[group]` dynamic routes, metadata, Image). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/core/page.tsx`, `src/app/core/features/**`
- `src/components/CorePage.tsx`
- `src/components/core/**` (`CorePage` helpers, `FeatureSections.tsx`, `ContactDialog.tsx`, `Reveal.tsx`, `core-marketing.module.css`)
- `src/content/core.ts` — **copy/description edits only. Plan figures, limits, trial days, add-on prices are facts frozen from `server/config/erm-plans.js` — do not change any number, price, limit or trial term. You may not delete `#module-<id>` anchors.**

## Goal

`/core/` is already the site's most persuasive page (19 masked screenshots, plans, onboarding). Your job is rhythm and hierarchy, not a rebuild.

## Design goals

1. **Hero** — keep the workspace screenshot and demo CTA; tighten type scale/spacing if the ported `/erm` design feels dense; ensure the "Request a Core demo" primary is visually dominant over "Explore features".
2. **Feature directory & feature pages** (`/core/features/{sell,stock,money,people}/`) — give the screenshot stacks rhythm: consistent section headers, captions that state what the user does on that screen, stable `#module-<id>` anchors preserved. Consider grouped grids instead of long single columns where it aids scanning. Lazy-load below-fold screenshots (`Image` without `preload`).
3. **Plan cards** — improve card hierarchy (plan name → price → what it includes → CTA) so the naira figure and trial note are scannable; the "Compare Core plans" link to `/pricing/#core` stays.
4. **FAQ / onboarding / compare sections** — light polish only; keep `ContactDialog` behavior exactly as is (`data-contact="demo"`, `CORE_CONTACT` links, `/contact/?interest=core&plan=…`).
5. **Copy** — Core serves retailers, wholesalers, showrooms, and any business managing products or orders. Never beverage-only, never "DrinksHarbour software". Descriptions in `core.ts` may be tightened where they don't change facts.

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme fixed; tokens only; new dark sections wrap `.band`. WCAG AA, 44px targets, one primary CTA per screen, reduced-motion support (`Reveal.tsx` already handles `data-reveal`; keep it).
- No invented numbers, customer counts, uptime, testimonials. Screenshot provenance rules in `context/site-structure.md` (masked captures only; don't add new screenshots).
- TS strict, no `any`; files under ~300 lines; extract components rather than growing `CorePage.tsx`.
- Don't edit `globals.css`, `site-chrome.*`, `landing.module.css`, or any file another agent owns.

## Verify

`npm run typecheck` — must pass; report it. Confirm: all four feature routes compile, anchors intact, plan figures unchanged (diff `core.ts` numbers against `server/config/erm-plans.js`-derived values currently in the file — they must be byte-identical), contact/demo paths unchanged.
