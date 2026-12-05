# Brief — WEBSITES REPOSITION AGENT (v2)

> **v2, 2026-12-05** — supersedes brief v1. The v1 design work (format cards, checkpoint timeline, enlarged preview, `websites.module.css`) is complete and merged; this brief repositions the page per the owner directive below, on top of that work. Directive and constraint anchors: `tasks/ceo-design-plan.md` §7 — read it first.

## The directive (owner, verbatim)

> "Arcetrix would build custom websites for businesses that want one and are already using Arcetrix Core."

The Website Design & Management service is now positioned as a **Core add-on**. The primary audience is a business **already running Arcetrix Core** that wants a website built and managed by Arcetrix on top of it. The Core connection is no longer an "optional integration" footnote — it is the **spine of the page**: the site is fed by the Core the customer already maintains.

## Working directory and read order

`/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `tasks/ceo-design-plan.md` §7 (directive + anchors) → `CLAUDE.md` → `context/company.md` → `context/website-service.md` → `context/arcetrix-core.md` (the Core facts you may reference) → `context/site-structure.md` → `context/theme.md` → the current `src/app/websites/page.tsx`, `src/app/websites/websites.module.css`, `WebsitePreview.tsx`, `website-preview.module.css` → `tests/site-smoke.mjs` and `tests/website-pricing.test.mjs`. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** — the installed Next.js (v16) has breaking changes vs. training data (app router conventions, metadata, `next/image` `preload`). Then code.

## Files you own (exclusive)

- `src/app/websites/page.tsx` (including its `metadata`)
- `src/app/websites/websites.module.css`
- `src/components/company/WebsitePreview.tsx`
- `src/components/company/website-preview.module.css`

**Do NOT touch:** `company.module.css` (about-contact-support agent owns it), `src/content/website-pricing.ts` (frozen), `src/content/offerings.ts` (homepage agent), `src/app/pricing/*` (pricing agent), `globals.css` / `site-chrome.*` (chrome agent), any `src/lib/**` or `src/app/api/**`.

## Repositioning goals

1. **Hero leads with the Core user.** The hero must land the add-on position instantly — e.g. kicker "Arcetrix Core add-on", h1 along the lines of "Already running Core? Add your website." (wording is yours; keep `id="websites-heading"`). The lede says what the site does and that it's fed by the Core they already maintain. CTAs: primary `/contact/?interest=websites`, secondary `/pricing/#websites` — both unchanged.
2. **Core connection as the spine.** Promote the current "direct line to your operations" section (`#integration-heading`) from a late section to the structural heart of the page — placed right after the hero or immediately after the formats, and visually dominant (full-width panel or `.band`). Its two grounded points carry the load: the business updates products, prices and availability in its Core workspace and the site displays what is approved for this channel; orders and quote requests flow into Core for staff to handle. The `/core/` link stays.
3. **Formats reframed around Core users.** The three `WEBSITE_PLANS` cards stay with their exact figures, but their framing should read "pick the shape of your site on top of Core" — e.g. section heading/intro repositioned, cards may note what each feeds (enquiries → Core, quotes → Core, orders → Core) using only the grounded integration facts. Checkout links stay intact on every card path (see anchors).
4. **Timeline stays, framing updates.** The four delivery steps and the three client-approval checkpoints ("You approve the scope / review the design / approve the working site") keep their treatment; adjust surrounding copy so the process reads as "adding a managed site to your existing Core operations," not as a standalone web project.
5. **FAQs updated only where published copy supports it.** Allowed: "Who handles my online orders?" may drop the "With an agreed Core integration" conditional phrasing (the connection is now the premise) and restate the two grounded points. Keep: domain answer, custom-scope answer, and the payment answer **verbatim** (it carries the deposit/balance/care mechanics — see anchors). Do not add new FAQs about capabilities you cannot ground.
6. **`WebsitePreview` stays honest.** Keep the illustrative Form & Frame asset and its honest figcaption. If you touch it, it stays enlarged/self-contained per v1 and remains clearly illustrative — do not present it as a real client site.

## Grounded facts (the ONLY claims you may make)

- Site under the client's own brand and domain; designed, built and managed by Arcetrix.
- The customer updates products, prices and availability in their Core workspace; the site displays what they approve **for this channel**.
- Orders and quote requests from the site flow into Core for staff to handle.
- Formats and limits exactly as `WEBSITE_PLANS` renders them (5/8/10 pages; 0/50/100 catalogue entries; 1/2/4 care hours — render from data, don't retype).
- Payment mechanics verbatim: 50% build deposit after scope approval → balance after approval before launch → monthly care from launch; custom terms in the proposal.
- Existing domains supported; custom/larger scope by written quote.

**Forbidden:** new capabilities (real-time sync, auto-publish, migrations, hosting/infrastructure specifics), new numbers, testimonials, customer counts. Positioning changes *who the page speaks to first*; it does not exclude non-Core visitors (checkout remains open exactly as today) and never claims Core or the site is beverage-only.

## Constraint anchors (must survive your edit — smoke-tested)

1. `src/content/website-pricing.ts` figures frozen; `tests/website-pricing.test.mjs` guards them.
2. The exact plan set — `brand-site`, `showroom`, `online-store` — and hrefs `/checkout/?plan=<id>`: `tests/site-smoke.mjs` collects every `/checkout/` link on `/websites/` and hits each plan route. Keep a checkout entry point per plan (e.g. on each format card or in a per-plan "Review {name} deposit" affordance) — currently only `/pricing/#websites` carries them, so adding them here is allowed and recommended, but never removing a link elsewhere is not your concern.
3. `/pricing/#websites` links (hero secondary CTA + "Compare website packages").
4. `/contact/?interest=websites` primary CTA.
5. Canonical `/websites/`; metadata title/description may be reworded to the add-on positioning, canonical and `alternates` shape stay.
6. `CompanyPage` wrapper: `main#main`, skip-link target, header/footer landmarks.
7. Existing section ids (`websites-heading`, `formats-heading`, `delivery-heading`, `integration-heading`, `website-faq-heading`, `website-start-heading`) — no other page deep-links to them today, but confirm against `tests/site-smoke.mjs` before renaming; keep heading structure and `aria-labelledby` valid.

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme: Core-red palette fixed; tokens only, never hard-coded colors; heroes and CTA stay `.band`; glass only where something sits behind it.
- WCAG AA contrast; ≥44px targets (48px primary); one primary CTA per screen; reduced-motion support; nothing readable under 12px.
- Copy ownership split: managed site = client's own brand; Core = behind the scenes (never "DrinksHarbour software"; never beverage-only).
- TS strict, no `any`; `page.tsx` under ~300 lines (extract components beside it if needed).
- Consistent with the v1 treatment already on the page (cards, pills, timeline vocabulary in `websites.module.css`).

## Verify

1. `npm run typecheck` — must pass; report the result.
2. `npm run test:checkout` — must pass (figures untouched).
3. `npm run build` then `ARCETRIX_TEST_URL=<start-url> node --test tests/site-smoke.mjs` per `tasks/launch-qa.md` — `/websites/` loads and every `/checkout/?plan=` link resolves.
4. Manual: hero + Core-spine panel at 375px (no overflow), anchors land below the header, deposit copy reads verbatim.
5. Report: files changed, constraint anchors confirmed, and the final hero positioning line you chose.
