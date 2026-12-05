# Brief — pricing page agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/site-structure.md`, `context/theme.md`, `tasks/full-website-launch.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** (app router, Link, metadata). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/pricing/page.tsx`
- `src/components/pricing/PlanSections.tsx`
- `src/components/pricing/pricing.module.css`

## Hard freeze

**No price, deposit, balance, care fee, plan limit, trial term or add-on figure may change.** All figures come from `src/content/website-pricing.ts` and `src/content/core.ts` (which mirror `server/config/erm-plans.js` and the launch scope). You change *presentation* only. If a layout change would tempt a copy change to figures, don't make it.

## Goal

Two audiences, one page: Core subscribers (compare plans, ask about a tier) and website buyers (compare packages, review deposit, open checkout). Make the choice obvious and the numbers trustworthy.

## Design goals

1. **Hero** — keep the two `heroLinks` anchors (`#core`, `#websites`); give them equal weight and clear target framing ("which one are you?" moment).
2. **Core section** — plan cards: consistent hierarchy (name → who it's for → price → includes → CTA); make the trial note (`{CORE_TRIAL_DAYS}-day trial for up to 50 products`) prominent but not alarming; "By quote" for Custom reads as a feature, not a dead end.
3. **Websites section** — the deposit/balance/care `breakdown` `<dl>` is the trust element: style it as a clean ledger with the deposit emphasized; keep the "Review {plan} deposit" buttons going to `/checkout/?plan=${plan.id}` unchanged.
4. **Payment steps** — the three `WEBSITE_STEPS` ("Confirm scope → Pay deposit → Approve and launch") are the strongest conversion element on the page; give them a numbered visual treatment.
5. **Custom / DrinksHarbour market notes** — keep both; light polish. DrinksHarbour terms correctly defer to the marketplace — keep that framing.
6. Anchor ids `#core` and `#websites` must remain (footer, hero, other pages link to them).

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme fixed; tokens only. WCAG AA, 44px targets, one primary CTA per screen, reduced-motion support.
- No invented numbers or claims; figures only from the content files as rendered today.
- TS strict, no `any`; keep `PlanSections.tsx` under ~300 lines (extract subcomponents if needed).
- Don't edit `globals.css`, `site-chrome.*`, content files, or any file another agent owns.

## Verify

`npm run typecheck` and `npm run test:checkout` — both must pass (`tests/website-pricing.test.mjs` guards figures; your work must not affect it). Report results. Confirm `#core`/`#websites` anchors, `/checkout/?plan=…` links and `/contact/?interest=core&plan=…` links unchanged.
