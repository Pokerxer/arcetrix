# Brief — site chrome agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/company.md`, `context/site-structure.md`, `context/theme.md`, `context/hero-design.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** (root layout, metadata, Link). Then read every file you will touch.

You are the **chrome agent — you own `globals.css` entirely.** No other agent may edit it; they file token/class requests in the plan's status table and you apply them. You win any conflict over a shared css file.

## Files you own (exclusive)

- `src/components/site-chrome.tsx`
- `src/components/SectionNav.tsx`
- `src/app/globals.css`
- `src/app/site-chrome.css`
- `src/app/layout.tsx`
- `src/app/not-found.tsx`
- `src/app/sitemap.ts` — **read-only**: indexing decisions are frozen
- `src/app/robots.ts` — read-only, same reason

## Goal

The header, footer and shared primitives are minimal but consistent. Your job: make the chrome feel like the frame of a designed product — and keep every other agent's pages working.

## Design goals

1. **Header** — polish the desktop nav and verify/fix the two-row mobile wrap (`--header-h` 90px): brand row, nav row, no jumpiness between breakpoints; `SectionNav`'s `aria-current` styling already matches `context/theme.md` — keep its behavior, polish visuals. "Contact us" header action stays reachable at every width.
2. **Footer** — improve hierarchy: brand + email block, three link groups, bottom bar. Keep every destination exactly (`/core/`, `/drinksharbour/`, `/websites/`, `/solutions/`, `/pricing/`, `/about/`, `/contact/`, `/support/`, `/privacy/`, `/terms/`, `/payments-policy/`, `mailto`, `#top`). Keep `CONTACT_EMAIL`, `WHATSAPP_DISPLAY`, `mailto()`, `whatsapp()` exports byte-identical — other files import them.
3. **`not-found.tsx`** — today it borrows `checkout.module.css` (owned by the policy/checkout agent). Redesign it with its own classes in `site-chrome.css` so it no longer depends on another agent's file. Keep `main#main`, the band hero pattern, and both recovery links.
4. **`layout.tsx`** — flagged audit item: the OG image still points at `/art/arcetrix-sculpture.webp`, the retired copper-knot poster (`context/hero-design.md` says it's unused). Replace the OG image with something representative (e.g. a Core screenshot from `public/core/screenshots/`, masked per provenance rules) or the hero poster asset, keeping honest alt text. Keep `metadataBase`, title, description, `Providers`, skip link, and both css imports.
5. **Shared primitives** — you may add utility classes to `globals.css` that other pages can use (e.g. generic `.steps`, `.timeline`, `.jumpGrid` patterns), but never change token values (`--band-bg`, `--ink`, `--accent`, `--button`, … — the Core-red palette is FIXED) and never remove or rename an existing class any page might use. Additive + new-file only for anything risky.
6. **Token requests** — check the status table in `tasks/ceo-design-plan.md` for notes filed by other agents; apply approved ones as additive token mappings (`.band` re-mappings allowed; value changes require CEO sign-off).

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme: Core-red palette fixed; components read tokens; `.band` re-maps tokens; glass only where something sits behind it.
- WCAG AA contrast (measured values in `context/theme.md`), 44px targets, 180ms/`--ease` transitions, reduced-motion + `prefers-reduced-transparency` fallbacks, global focus-visible.
- TS strict, no `any`; files under ~300 lines.
- Don't edit any page or component another agent owns. `site-chrome.tsx` is yours — but `Arrow`, `SiteHeader`, `SiteFooter`, `Mark` are imported everywhere: keep their export names and props.

## Verify

`npm run typecheck` — must pass; report it. Then `npm run build` (chrome touches global css + layout, so the full build is your responsibility) and `npm run test:checkout`. Confirm: skip link lands on `main#main` on every layout type, header/footer links intact, mobile header at 375px (no overflow, no wrap-jitter), OG image resolves, sitemap/robots untouched (`git diff src/app/sitemap.ts src/app/robots.ts` must be empty).
