---
name: ceo-design-plan
description: CEO master plan for the Arcetrix site redesign — audit, client-attraction strategy, subagent roster with file ownership, status table and verification.
type: plan
owner: ceo
created: 2026-12-05
---

# Arcetrix site redesign — CEO master plan

Read order for any agent joining this work: `CLAUDE.md` → `context/company.md` (+ the four offering contexts) → `context/site-structure.md` → `context/theme.md` → `context/hero-design.md` → this file → your own brief in `tasks/ceo-design-briefs/`. Before writing any code, read the relevant guides in `node_modules/next/dist/docs/` — the installed Next.js (v16) has breaking changes vs. training data.

---

## 1. Design audit (2026-12-05)

Overall: the site has a distinctive, coherent theme (Core-red band over paper, glass surfaces, live 3D hero diagram) and honest, well-separated copy. Its weaknesses are *visual evidence and conversion polish*, not voice.

### What works

- **Theme discipline.** One fixed palette, tokens only (`.band` re-maps tokens), glass used only where something sits behind it. Measured contrast values recorded in `context/theme.md`.
- **Copy ownership split** (Core = behind the scenes; DrinksHarbour = marketplace brand; website = client's brand) is respected everywhere.
- **Hero diagram** is a real product explanation, not decoration; SVG poster fallback + reduced-motion handling are done properly.
- **Honesty baseline.** No fake testimonials or invented numbers; prices, deposits and balances are transparent; checkout copy states exactly what happens next.
- **A11y fundamentals:** skip link, `main#main`, 44px targets, focus-visible, aria-current nav, reduced-motion.

### Weak points per route

| Route | Finding |
|---|---|
| `/` | After the strong hero, everything is typographic lists: `#how-it-works` is a bare `<dl>`, "Find your workflow" is a plain link list, no product imagery, no trust anchors. The hero copy leads with Core ("One workspace. Every channel.") and underplays the website service — the offering most site visitors may want first. Proof is absent: the 19 masked Core screenshots and the worked retailer flow exist but are barely surfaced. Two CTAs in hero is fine, but the page gives no reason to believe (screens, scope, process). |
| `/core/` | Strongest page (screenshots, plans, onboarding, FAQ, demo dialog). Weaknesses: visual density and rhythm of the ported `/erm` design, jump nav styling, plan-card hierarchy, and the FAQ/compare sections feel flat. Feature pages (`/core/features/*`) are long screenshot stacks that need rhythm and consistent section treatment. |
| `/drinksharbour/` | Hero image (gift ribbon) doesn't explain a marketplace; the page is mostly text columns with no product/marketplace evidence; role cards and vendor steps are plain. It must stay honest — no marketplace screenshots exist yet — so improve structure, hierarchy and CTA clarity instead of inventing imagery. |
| `/websites/` | Good copy and process; `WebsitePreview` is small and easy to miss; formats grid and FAQ are plain; delivery timeline lacks visual anchoring. |
| `/solutions/` | Four uniform rows with icons and steps — readable but monotone; jump list styling is basic; no visual differentiation between the four business types. |
| `/pricing/` | Cards are functional but flat: no "how to choose" guidance, plan-card hierarchy is weak, deposit/balance breakdowns read like ledgers. **No price changes allowed** — design only. |
| `/about/`, `/contact/`, `/support/` | About is thin (no story beyond the three offerings); contact form is functional but the sidebar and channels lack polish; support reuses `PolicyPage`, which reads like a legal page rather than a help hub. |
| `/terms/`, `/privacy/`, `/payments-policy/`, `/checkout*` | Functionally complete, visually bare. Polish only — **no logic changes** in `src/lib/**` or `src/app/api/**`, no field/flow changes in `CheckoutForm`. |
| Site chrome | Header/footer are minimal; footer is fine but the header nav is a flat text row; mobile header wraps to two rows (verify no jumpiness); `not-found.tsx` is unloved. Flagged 2026-12-05: (a) `layout.tsx` OG image still points at `/art/arcetrix-sculpture.webp` — the retired copper-knot poster (`context/hero-design.md` marks it for deletion); (b) `not-found.tsx` imports `checkout.module.css`, owned by the policy/checkout agent — chrome agent will give it its own classes instead. |

### Why the site currently fails to attract/convert

1. **No visible proof** — a visitor can go through the whole site without seeing the product once (except `/core/`).
2. **Weak visual hierarchy below the hero** — everything after page one is the same typographic texture; nothing scannable, nothing memorable.
3. **CTA paths are correct but un persuasive** — CTAs are reached through prose, not through structured "pick your situation" moments.
4. **Mobile experience unverified** — hero sizes, two-row header, and long text sections were never checked at real widths (launch-qa notes browser checks are pending).

---

## 2. Client-attraction strategy (honest improvements only)

Rules from `context/site-structure.md`: **no customer counts, uptime figures or testimonials in public copy until verified.** So trust must be built from things that are true and checkable:

1. **Proof through product.** Surface the existing 19 masked Core screenshots in better rhythm (bento/grid, captions that explain the workflow). Homepage gets a "see the software" moment linking to `/core/features/…` — no new claims, just visibility of what exists.
2. **Proof through transparency.** Publish scope, limits, prices, deposit mechanics and the step-by-step process on every selling surface (already written — make it scannable: comparison tables, numbered timelines, "what's included" checklists).
3. **Proof through demonstration.** The worked retailer flow (two shops + warehouse) is a real, checkable explanation — give it a diagram/timeline treatment on `/` and reuse its structure on `/about/`.
4. **Proof through specificity.** Replace generic claims with concrete deliverables ("up to 24 pages, deposit ₦150,000, care 1 h/month") — specifics read as competence without invention.
5. **Conversion polish.** One primary CTA per screen; every page ends with a situation-matched next step (`interest=` preselection already works); checkout states error/recovery paths clearly.
6. **Mobile + a11y as features.** Verify at 1440/768/375: no horizontal overflow, hero heights sane, 44px targets, AA contrast unchanged.

**Forbidden:** invented testimonials, customer counts, uptime claims, portfolio claims, price/plan figure changes, checkout logic changes, sitemap indexing changes.

---

## 3. Subagent roster (file ownership — no overlaps)

Shared-file rules:
- `src/app/globals.css`, `site-chrome.css`, `site-chrome.tsx`, `SectionNav.tsx` → **chrome agent only**. Everyone else requests tokens in their brief notes; the CEO arbitrates.
- `landing.module.css` (shared by `/`, `/drinksharbour/`, `/solutions/`) → **homepage agent only**, additive edits only (may append new classes; must not change existing rules that sibling pages use).
- `company.module.css` (shared by `/about/`, `/contact/`, `/websites/`) → **about/contact/support agent only**, additive edits only. The websites agent must not edit it — it creates/edits `website-preview.module.css` and may append to a new `websites.module.css` if needed.
- Agents who need a token change file a note under "Status table → notes"; chrome agent applies it.

| # | Agent | Brief | Owns (exclusive) |
|---|---|---|---|
| 1 | `homepage` | `tasks/ceo-design-briefs/homepage.md` | `src/app/page.tsx`, `src/components/landing/home.module.css`, `src/components/landing/landing.module.css` (additive), `src/content/offerings.ts` (copy edits only, facts unchanged), hero component files (`HeroArt.tsx`, `hero-art.module.css`, `hero-layout.ts`) if hero tweaks are needed — layout values only in `hero-layout.ts` |
| 2 | `core-pages` | `tasks/ceo-design-briefs/core-pages.md` | `src/app/core/**`, `src/components/CorePage.tsx`, `src/components/core/**`, `src/content/core.ts` (copy/description only — **no plan figures, limits, trial terms**) |
| 3 | `drinksharbour` | `tasks/ceo-design-briefs/drinksharbour.md` | `src/app/drinksharbour/page.tsx` (new `drinksharbour.module.css` allowed beside it) |
| 4 | `websites` | `tasks/ceo-design-briefs/websites.md` | `src/app/websites/page.tsx`, `src/components/company/WebsitePreview.tsx`, `src/components/company/website-preview.module.css` |
| 5 | `solutions` | `tasks/ceo-design-briefs/solutions.md` | `src/app/solutions/page.tsx`, `src/content/business-solutions.ts` |
| 6 | `pricing` | `tasks/ceo-design-briefs/pricing.md` | `src/app/pricing/page.tsx`, `src/components/pricing/**` — **no price/figure changes** |
| 7 | `about-contact-support` | `tasks/ceo-design-briefs/about-contact-support.md` | `src/app/{about,contact,support}/`, `src/components/company/CompanyPage.tsx`, `ContactForm.tsx`, `company.module.css`, `contact.module.css` |
| 8 | `policy-checkout` | `tasks/ceo-design-briefs/policy-checkout.md` | `src/app/{terms,privacy,payments-policy}/`, `src/app/checkout/**`, `src/components/policy/**`, `src/components/checkout/**` — markup/style only, **no `src/lib/**` or `src/app/api/**`** |
| 9 | `chrome` | `tasks/ceo-design-briefs/chrome.md` | `src/components/site-chrome.tsx`, `SectionNav.tsx`, `src/app/globals.css`, `src/app/site-chrome.css`, `src/app/layout.tsx`, `src/app/not-found.tsx`, `src/app/sitemap.ts` (read-only; no indexing changes) |

---

## 4. Hard rules for the whole team

1. **Theme is fixed.** Core-red palette per `context/theme.md`; do not change any color token value. New dark sections wrap in `.band`. Components read tokens, never hard-coded colors. Glass only where something sits behind it to blur.
2. **Quality bar (theme.md design rules):** WCAG AA contrast, ≥44px touch targets (48px primary), one primary CTA per screen, 180ms transitions with `--ease`, reduced-motion support, focus-visible everywhere, nothing readable below 12px.
3. **Copy ownership split** (CLAUDE.md): Core = behind the scenes; DrinksHarbour = marketplace brand; managed site = client's own brand. Never call Core "DrinksHarbour software"; never frame Core as beverage-only. No invented testimonials/numbers/customer counts/uptime.
4. **Files under 200–300 lines**; decompose aggressively; new components colocated or promoted to `/components/...` following existing patterns.
5. **TypeScript strict, no `any`.** Tailwind v4 + CSS modules consistent with existing `globals.css` patterns.
6. **No changes to:** checkout business logic (`src/lib/**`, `src/app/api/**`), prices or plan figures (`src/content/website-pricing.ts`, plan figures in `src/content/core.ts`, `server/config/erm-plans.js`), sitemap indexing decisions, hero design concept (TONES/palette in `hero-layout.ts` may be *tuned only with CEO sign-off*).
7. **Next.js warning:** the installed Next.js has breaking changes. Before coding, read the relevant guides under `node_modules/next/dist/docs/` (app router, layout/page conventions, metadata, Image, Link) for every API you touch.
8. **Verification after coding:** run `npm run typecheck` and report results in your completion note. If you touched a page with prices, also run `npm run test:checkout`. The CEO runs the full suite (below) after merges.

---

## 5. Status table

| Agent | Files | Status | Notes |
|---|---|---|---|
| homepage | `page.tsx`, `home.module.css`, `landing.module.css`, `offerings.ts`, hero files | done | `#how-it-works` → three-channel flow diagram + dark Core panel; new `ProofScreens.tsx` bento of 4 real masked screenshots (deep links to feature anchors); "Find your workflow" → 2×2 icon cards. `landing.module.css`/`offerings.ts`/hero untouched. CEO fixed one smoke failure: aside link `/core/features/` (no index route) → `/core/`. |
| core-pages | `src/app/core/**`, `CorePage.tsx`, `components/core/**`, `core.ts` copy | done | CorePage decomposed into `CoreHero`/`JumpNav`/`CorePlans`/`CoreFaq`; plan cards rebuilt (dominant figure + features checklist); feature pages: numbered module rows with captions, shared JumpNav; 19 honest `screenCaption`s added. Plan figures verified unchanged vs `server/config/erm-plans.js`. |
| drinksharbour | `drinksharbour/page.tsx` | done | Own `src/components/landing/drinksharbour.module.css` — page fully decoupled from `landing.module.css`. Hero three-audience handoff; vendor steps as timeline with outcome lines. Copy derived from existing facts only; anchors `#sell`/`#top` preserved. |
| websites | `websites/page.tsx`, `WebsitePreview*` | done | Formats as framed scope-fact cards; delivery timeline with approval-checkpoint pills; `WebsitePreview` enlarged + self-contained module; Next 16 `preload` convention. No figure changes. |
| solutions | `solutions/page.tsx`, `business-solutions.ts` | done | Own `solutions.module.css`; anchor cards on band; alternating plain/sheet rows; numbered steps; closing `.band` CTA. `business-solutions.ts` unchanged; `/solutions/#id` links intact. |
| pricing | `pricing/page.tsx`, `components/pricing/**` | done | Design only — figures frozen (verified by `test:checkout`). Plan hierarchy: limits vs includes separated; "How to choose" / "Which package fits?" guides from published facts; websites section on full-bleed tint. `PlanSections.tsx` now a barrel. |
| about-contact-support | about/contact/support, CompanyPage, ContactForm, company/contact css | done | About: worked-example timeline (illustrative tag, checkable facts); Contact: channel cards, behavior untouched; Support: rebuilt as help hub (no longer PolicyPage). New `about.module.css`/`support.module.css` — `company.module.css` byte-identical. |
| policy-checkout | policy pages, `checkout/**`, `components/{policy,checkout}/**` | done | Markup/style only, zero logic changes (verified by tests). Status chips + icon set, sticky policy index (desktop) / collapsible (mobile). Own runtime smoke passed pre-merge. |
| chrome | chrome files, `globals.css`, `layout.tsx`, `not-found.tsx` | done | Real header overflow bug fixed (two-row breakpoint 760→900px); 12px type floor on mobile nav; footer kicker hierarchy; `not-found.tsx` de-coupled from `checkout.module.css`; OG image fixed (retired sculpture → masked Core POS capture). `globals.css` deliberately untouched (risk of breaking sibling pages mid-flight; see cleanup backlog). |
| CEO | this plan, briefs, final verification | done | Dispatched all 9 agents (2026-12-05). Full suite green after fixes: typecheck ✅ · test:checkout 7/7 ✅ · build ✅ (26 routes) · test:checkout-integration ✅ · site-smoke 26/26 ✅ (after `/core/features/` link fix). |
| websites-reposition | `src/app/websites/**`, `WebsitePreview*` per brief v2 | done | **§7 directive landed (2026-12-05).** Hero: "Already running Core? Add your website." + "Arcetrix Core add-on" kicker; new full-width `.band` Core-spine section after the hero; formats gain "Into Core" fact rows + per-card deposit links; positioning FAQ added; all anchors verified intact (figures frozen, plan set + checkout hrefs, `/pricing/#websites`, `/contact/?interest=websites`, mechanics copy verbatim). CEO cross-page follow-ups applied same day: offerings.ts (lede/summary/meta), pricing websites intro, about card, contact lede, `context/website-service.md` heading. Suite re-verified green: typecheck ✅ · test:checkout 7/7 ✅ · build ✅ · smoke 26/26 ✅. |
| checkout-v2 | `src/app/checkout/**`, `src/components/checkout/**` (markup/style only) | done | **§8 directive landed (2026-12-05).** All 8 ideas adopted (2 scoped: strip gated on `ARCETRIX_CHECKOUT_ENABLED`, sticky summary guarded by viewport height). Zero logic changes verified by diff-scope check + tests. Suite green: typecheck ✅ · test:checkout 7/7 ✅ · build ✅ · checkout-integration ✅ · smoke 26/26 ✅. Remaining notes in §8: paid-state kickoff link only renders after real verification; `.form input.lookupInput` relies on order-based specificity (append block must stay below form rules). |

### Cleanup backlog — delete only after the app is first committed to git

The app tree is currently untracked, so deletions are unrecoverable (chrome-agent note, 2026-12-05). Queue:

1. `public/art/arcetrix-sculpture.webp` (250KB) — fully unreferenced since the OG-image fix; `context/hero-design.md` "Leftovers" already approves.
2. `src/components/OfferingPage.tsx` — no longer imported anywhere; plus its supporting block in `globals.css` (the "Offering pages (OfferingPage.tsx)" section: `.offerings`/`.grid-list`/`.row-list`/`.steps` rules, and the dead `.core-h1`/`.core-cta`/`.core-h2-sm`/`.bleed` block). Verify `OfferingPage` grep is still empty before deleting.
3. Unused selectors in `landing.module.css` flagged by the solutions agent (`.jumpList`, `.solutionRow`, `.solutionIntro`, `.solutionDetail`, `.solutionExample`, `.stepList`) — confirm `/` and `ProofScreens.tsx` no longer use them.
4. Optional (needs sign-off): `src/app/opengraph-image.tsx` (Next 16 `ImageResponse`) for a branded share card — existing assets are provenance-masked, so nothing makes a great OG image today.

### Pending visual pass (browser, not CSS-verified)

Agents verified mobile layouts in CSS only. Before launch, check at 1440/768/375: no horizontal overflow, hero heights, two-row header at 761–900px, homepage proof bento + flow diagram, pricing full-bleed tint (relies on `body{overflow-x:clip}`), websites preview + timeline, contact sticky sidebar, support jump panel, about worked-example panel, drinksharbour timeline.

---

## 6. Verification commands (CEO, after agents land)

```bash
cd /Users/mac/Documents/drinksharbour/client/apps/arcetrix
npm run typecheck
npm run test:checkout
npm run build
npm run test:checkout-integration   # after build
# smoke (optional): npm run start -- --port 3014 &
# ARCETRIX_TEST_URL=http://127.0.0.1:3014 node --test tests/site-smoke.mjs
```

Also verify visually at 1440 / 768 / 375 widths: no horizontal overflow, hero sane, header wrap, 44px targets, one primary CTA per screen.

---

## 7. Repositioning directive — Websites as a Core add-on (2026-12-05, status: done)

**Owner directive (verbatim):** "Arcetrix would build custom websites for businesses that want one and are already using Arcetrix Core."

The Website Design & Management service is repositioned as a **Core add-on**: the primary audience is a business already running Arcetrix Core that wants a website built and managed by Arcetrix on top of it. The `/websites/` page leads with that audience (e.g. "Already running Core? Add your website.") and the Core connection stops being an "optional integration" footnote — it becomes the spine of the page: the site is fed by the Core the customer already maintains.

**Grounded facts the reposition agent may assert (all already published):**
- "Update products, prices and availability in your Core workspace; the site displays what you approve for this channel." (`context/website-service.md`, current `integrationPoints`)
- "Orders and quote requests from the site flow into Core for your staff to handle."
- The site is the client's own brand and domain; three formats (Brand Site, Showroom, Online Store) with the exact pages/catalogue/care limits in `src/content/website-pricing.ts`; 50% build deposit after scope approval, balance after approval before launch, care starts at launch; custom scope by written quote; existing domains supported.

**Reframing allowed, invention forbidden:** no new capabilities (no real-time sync, auto-publish, migration, or hosting-infrastructure claims), no new numbers, no testimonials. The three packages, checkouts and deposit mechanics remain open exactly as today — the positioning change is about *who the page speaks to first*, not about excluding anyone.

**Constraints that must NOT break (constraint anchors):**
1. `src/content/website-pricing.ts` figures frozen — guarded by `tests/website-pricing.test.mjs`.
2. The exact plan set `brand-site`, `showroom`, `online-store` and hrefs `/checkout/?plan=<id>` — `tests/site-smoke.mjs` collects every `/checkout/` link on `/websites/` and hits each plan route.
3. `/pricing/#websites` links (hero secondary CTA and "Compare website packages").
4. `/contact/?interest=websites` primary CTA.
5. Deposit/balance/care mechanics copy exactly: 50% build deposit after scope approval → balance after approval before launch → monthly care from launch; custom terms in the proposal.
6. The "client's own brand" copy rule (CLAUDE.md): the site is the client's brand; Core is the operations backbone. Core = behind the scenes still applies.
7. Canonical `/websites/`; `main#main` landmarks via `CompanyPage`; read `tests/site-smoke.mjs` before renaming any id.

**Brief:** rewritten as v2 → `tasks/ceo-design-briefs/websites.md` (WEBSITES REPOSITION AGENT).

**Context (2026-12-05):** the §1–§5 redesign completed with all 9 agents done and the full suite green before this directive arrived. The current `/websites/` page (format cards, checkpoint-pill timeline, enlarged `WebsitePreview`, `websites.module.css`) reflects brief v1 and is the v2 starting point — v2 repositions audience and emphasis on top of it. The follow-up copy changes above are **new reopenings** for agents whose sections are already marked done; each is a small, contained task for its owning agent.

**Recommended copy-consistency follow-ups (applied by the CEO on 2026-12-05, facts unchanged):**
| Where | Owner | Follow-up |
|---|---|---|
| `src/content/offerings.ts` websites summary (rendered on `/` and offering cards) | homepage agent | ✅ Applied: lede/summary/metaDescription now lead with "for businesses already running Arcetrix Core … on top of your Core workspace" |
| `src/app/page.tsx` `#websites` section copy | homepage agent | ✅ Covered: the homepage offering cards render `offerings.ts` copy, so the lede/summary edits above carry the framing |
| `/pricing/#websites` intro copy in `PlanSections.tsx` | pricing agent | ✅ Applied: "…design and build under your brand, on top of your Core workspace" |
| `/about/` website card description | about-contact-support agent | ✅ Applied: "…built on the Core the business already runs" |
| `/contact/` lede | about-contact-support agent | ✅ Applied: "add a managed website to your Core workspace" |
| `/checkout/` intro | policy-checkout agent | No change required (copy is audience-neutral); optional review only |

---

## 8. Directive — checkout v2, deeper design/UX pass (2026-12-05, status: done)

**Owner directive (verbatim):** "work on the checkout page."

Scope: the website-deposit checkout surfaces — `/checkout/` (picker, review, unavailable fallback) and `/checkout/return/` (lookup + receipt states), plus `CheckoutFrame`/`checkout.module.css`/`icons.tsx`. The v1 policy-checkout agent's polish pass is merged; this is a **deeper conversion-trust pass**, not a redo.

**Audit summary (full walkthrough in `tasks/ceo-design-briefs/checkout-v2.md`):** the surface is honest and mechanically solid, but (1) there is no "how this works" narrative before the ask, (2) the pay CTA has no trust/recovery moment around it, (3) the order summary doesn't stick on desktop, (4) the plan picker shows only name + deposit when build/care figures are one property away, (5) the return-page lookup doesn't explain the `arc-web-…` reference format, (6) the paid state ends without a kickoff contact affordance, (7) the frame hero is oversized for a utility page (shared `.hero` rules are depended on by `not-found.tsx` — solve additively), (8) the unavailable fallback lacks card parity.

**Constraint anchors (locked):**
1. **Zero logic changes** — no `src/lib/**`, no `src/app/api/**`; `CheckoutForm`/`PaymentStatus` markup/classname/static text only (fetch, sessionStorage attempt handling, Kora-origin validation, validation attributes, router flow, error semantics, every `id`/`name` including `name="reference"` byte-identical).
2. Figures frozen (`website-pricing.ts` via `formatNaira`); plan set exactly `brand-site`/`showroom`/`online-store`; `/checkout/?plan=` hrefs intact.
3. `tests/site-smoke.mjs` invariants: "Deposit due now" + "Build balance due" strings and a `/checkout/return/` link on every plan page; unknown-plan page 200 with **no** "Deposit due now" and a `?plan=brand-site` link; `<input name="reference">` on the return page; one `<main>`/one `<h1>` per route; `robots: noindex`, `referrer: no-referrer`, sitemap-excluded; unique titles/descriptions.
4. Mechanics copy verbatim (scope confirmation intro; "Website care is billed separately…"; agreement sentence); grounded additions allowed, rewording not.
5. `checkout.module.css` `.hero`/`.hero h1`/`.hero p` rules stable (`not-found.tsx` depends on them); existing class exports stable, additions additive.
6. Theme (tokens, `.band`, AA, 44/48px, reduced-motion, one primary CTA per screen), copy ownership rules, files ≤300 lines, TS strict.
7. Verification: `npm run typecheck`, `npm run test:checkout`, then build + `npm run test:checkout-integration` + site smoke per `tasks/launch-qa.md`.

**Brief:** `tasks/ceo-design-briefs/checkout-v2.md` (self-contained; v1 brief kept for history). Candidate ideas to evaluate on merit: 3-step "how this works" strip, sticky desktop summary with mobile collapse, CTA trust/recovery moment, picker enrichment, lookup help, paid-state next action, calm hero modifier, fallback parity — adoption is per-merit with reasons in the completion note.

**Deliberately excluded (money flow):** amounts and deposit math, plan set and pricing source, `checkoutAvailable()` semantics, initialize/verify/webhook handlers, Kora redirect + origin validation, agreement version, sessionStorage attempt ids, robots/sitemap indexing. No security/compliance claims (no PCI wording) are to be added.
| `context/website-service.md` | CEO | ✅ Applied: intro and "Optional connection" heading updated to the add-on premise |
