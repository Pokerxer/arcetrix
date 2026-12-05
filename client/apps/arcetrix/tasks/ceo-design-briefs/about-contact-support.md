# Brief — about / contact / support agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/company.md`, `context/website-service.md`, `context/example-retailer-flow.md`, `context/site-structure.md`, `context/theme.md`, `tasks/company-journeys.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** (app router, metadata, client components, Link). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/about/page.tsx`
- `src/app/contact/page.tsx`
- `src/app/support/page.tsx`
- `src/components/company/CompanyPage.tsx`
- `src/components/company/ContactForm.tsx`
- `src/components/company/company.module.css` — **additive edits only** (append new classes; never change or delete an existing rule: `/websites/` renders with this file and its agent can't edit it)
- `src/components/company/contact.module.css`
- A new `src/components/company/support.module.css` if the support hub needs its own styles (create it; do **not** edit `src/components/policy/*` — the policy/checkout agent owns those)

## Goal

About is the trust page, contact is the conversion page, support is the reassurance page. Today all three read as thin or borrowed: About has no story beyond the three offerings, Contact works but its sidebar is plain, and Support renders inside `PolicyPage` so it reads like a legal document instead of a help hub.

## Design goals

1. **About** — keep the hero, the three-offering cards, and the ownership `ol`. Give the ownership steps a visual treatment (numbered timeline, consistent with the sites' `.steps` vocabulary). Make the "beverage retailer that sells in its shop, through its own website and on DrinksHarbour" worked example a clearly framed narrative (it is the honest proof from `context/example-retailer-flow.md`) — no invented customers, numbers or testimonials.
2. **Contact** — polish the two-column layout: give the sidebar channels (Email, WhatsApp, DrinksHarbour orders) card treatment with clear affordances; improve the `ContactForm` field styling, focus states and the draft-explanation copy placement. **Do not change `ContactForm` behavior**: the `interest=` preselection, subject/message composition, and "open in email / WhatsApp" draft actions must behave exactly as today (they are verified by journeys and smoke tests). Markup/classname/text polish only.
3. **Support** — rebuild as a proper help hub rather than a `PolicyPage` render: three audience paths (Core users, managed-website clients, marketplace order customers) plus the payment-help path, each a scannable card or panel with the right destination link (email/WhatsApp drafts, `/checkout/return/`, DrinksHarbour support, `/payments-policy/`). Keep every existing destination and the "keep your reference / never share codes" safety copy. The `mailto(…)` and `whatsapp(…)` subjects/texts stay.
4. **Consistency** — same section rhythm as the rest of the site: `.band` heroes, token-based cards, generous spacing. Keep `CompanyPage` (header/footer/main landmarks) as the wrapper; you may polish its props/types but it must keep rendering `SiteHeader`, `main#main`, `SiteFooter`.
5. **CTAs** — About ends with one primary (`/contact/`); Contact's primary is the enquiry form path itself; Support has no selling CTA — its "CTA" is the correct destination per problem.

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme fixed; tokens only; heroes stay `.band`. WCAG AA, 44px targets, one primary CTA per screen, reduced-motion support, nothing readable under 12px.
- Copy ownership split: Core = behind the scenes; DrinksHarbour = marketplace brand; managed site = client's brand. No invented testimonials, customer counts, uptime or response-time promises on the support page.
- TS strict, no `any`; files under ~300 lines.
- Don't edit `globals.css`, `site-chrome.*`, `landing.module.css`, `src/components/policy/*`, or any file another agent owns.

## Verify

`npm run typecheck` — must pass; report it. Confirm: contact form behavior unchanged (read `tests/site-smoke.mjs` before touching any id or route — `/contact/?interest=…&plan=…` links from other pages must keep working); support destinations intact (`/checkout/return/`, `/payments-policy/`, DrinksHarbour support URL); mobile check at 375px (sidebar stacks, no overflow).
