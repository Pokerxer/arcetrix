# Brief — CHECKOUT V2 AGENT (deeper design/UX pass)

> **v2, 2026-12-05** — supersedes (does not replace) the v1 brief in `tasks/ceo-design-briefs/policy-checkout.md`, which stays for history. The v1 agent already landed markup/style polish: summary card with red top rule and shadow, ledger rows with an emphasized deposit total, state chips + icons, agreement box treatment, sticky/collapsible policy index on the policy pages. This brief is a **deeper conversion-trust pass** on the same surfaces. Directive and anchors: `tasks/ceo-design-plan.md` §8.

## Scope

Website-deposit checkout surfaces only:
- `/checkout/` — plan picker (no `plan` param), review page (`/checkout/?plan={brand-site,showroom,online-store}`), unavailable-payment fallback.
- `/checkout/return/` — reference lookup, and the paid / pending / failed / error receipt states.
- Shared: `CheckoutFrame.tsx` (band hero + body), `checkout.module.css`, `icons.tsx`.

## Working directory and read order

`/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `tasks/ceo-design-plan.md` §8 → `tasks/ceo-design-briefs/policy-checkout.md` (v1 history) → `CLAUDE.md` → `context/site-structure.md` (checkout rules) → `context/theme.md` → `tasks/full-website-launch.md` (commercial decisions) → README.md "Website deposits" section (grounded flow facts) → the current `src/app/checkout/page.tsx`, `src/app/checkout/return/page.tsx`, `src/components/checkout/*` → **`tests/site-smoke.mjs` (the string/anchor invariants)** and `tests/website-pricing.test.mjs` → `src/lib/checkout/terms.ts` (read-only). **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** — the installed Next.js (v16) has breaking changes vs. training data (server components, `searchParams` as a Promise, client components, metadata/robots). Then code.

## CEO audit (2026-12-05) — paying-customer walkthrough

**What already works (v1, keep):** honest copy throughout; ledger with emphasized "Deposit due now"; recovery links on every state; `role="status"`/`role="alert"` live regions; 48px fields/buttons with focus-visible; agreement box with checked-state accent; busy/disabled CTA; unknown-plan fallback works.

**Top weaknesses, in order of impact:**

1. **No "how this works" narrative before the ask.** The review page jumps straight into contact fields. A first-time payer doesn't see the arc: confirm scope → pay the deposit on Kora's hosted page → Arcetrix verifies it here → kickoff. The only process line is the small hint under the button. Grounded flow facts exist in README "Website deposits" (buyer confirms written scope; deposit checkable by Arcetrix reference; a verified deposit credits part of the build fee; balance and care invoiced separately).
2. **The pay CTA has no trust moment around it.** Below the button sits one hint line; the recovery path ("Check an existing payment") lives in the summary aside, far from the moment of commitment. What happens after payment, and what happens if something goes wrong, are not adjacent to the decision.
3. **Summary is static on desktop** (`align-items: start`, no sticky): at 1440px the form is tall while the amounts scroll away. Sticky summary on desktop would keep "Deposit due now" in view at the moment of the click; it must collapse gracefully to today's stacked order at ≤760px (summary still first — amount before ask — which is correct).
4. **Plan picker is a bare two-value list** (name + deposit). The build price, monthly care and what each format feeds are one `WEBSITE_PLANS` property away but not shown, and there is no pointer to `/pricing/#websites` for full comparison — the picker undersells comparison even though the data is already loaded.
5. **Return-page empty state gives no help finding the reference.** The lookup form doesn't say what a reference looks like (`arc-web-…` is the real format, already shown in `PaymentStatus` and in the form error notice) or where it comes from.
6. **Paid state ends without a next action.** "The next step is to arrange your project kickoff with us" — but there is no contact affordance on the paid receipt; the only links are "Get help" (support anchor) and, on failed, "Return to pricing".
7. **Frame hero is oversized for a utility page.** `.hero h1` scales to ~7rem — right for marketing, heavy for checkout; it slows the trip to the numbers. Note: `not-found.tsx` renders the same `.hero`/`.hero h1`/`.hero p` rules (see the css header comment) — solve with an additive modifier class on the checkout frame, **not** by editing the shared rules.
8. **Unavailable fallback is plain** relative to the summary card next to it (no card parity, no hint that existing payment lookup stays available — which it does per `ARCETRIX_CHECKOUT_ENABLED` semantics).

## The assignment — evaluate on merit, implement what earns its place

These ideas are candidates, not mandates. Adopt each only if it measurably improves trust or scannability without breaking an anchor; explain any rejection in your completion note.

1. **"How this works" 3-step strip** (review → pay on Kora's hosted page → verified back here, reference in hand). Honest wording only, grounded in README + existing copy. Placement: top of the review grid or above the form. Numbers, not decoration.
2. **Sticky order summary on desktop** (CSS `position: sticky; top: calc(var(--header-h) + 12px)`), collapsing to the current stacked layout on mobile. Verify it never overlaps the header band and never traps content on short viewports.
3. **Trust moment at the CTA:** keep the Kora hint, and add a compact "after payment" + recovery line adjacent to the button (e.g. "You'll check your deposit here with an Arcetrix reference" → `/checkout/return/`). Only claims grounded in existing copy — Kora collects your payment details on its hosted page; the balance is invoiced after approval; care is billed separately. **No security/compliance claims** (no PCI language, no "we never see your card" phrasing).
4. **Picker treatment:** keep the exact hrefs and the `brand-site` link the smoke test needs; enrich rows with build price + care from `WEBSITE_PLANS` (render from data), add a `/pricing/#websites` comparison link. Keep the page free of "Deposit due now" text (smoke asserts its absence on the unknown-plan path, and the picker shares that path).
5. **Return-page lookup help:** a grounded hint under the input (reference format `arc-web-…`, as shown on the receipt) and/or where to find it. Static text only.
6. **Paid-state next action:** a `/contact/` (or `/contact/?interest=websites`) link beside "arrange your project kickoff" — grounded by the existing sentence. Optional: visual parity pass so paid/pending/failed states stay distinct with tokens only.
7. **Checkout frame hero:** additive `.checkoutHero`-style modifier to calm the display scale for utility context; shared `.hero` rules untouched.
8. **Fallback polish:** give the unavailable panel the same card parity as the summary; it may mention that checking an existing payment still works (true per config semantics) — no promises about when online payment returns.

## Hard constraints — ZERO logic changes

1. **Never touch:** `src/lib/**`, `src/app/api/**`, `robots.ts`, `sitemap.ts`. Not even an import path.
2. **`CheckoutForm.tsx` / `PaymentStatus.tsx`:** markup, classname and *static* text only. The fetch calls, payload fields, `CHECKOUT_AGREEMENT_VERSION` import, sessionStorage attempt handling, Kora-origin validation, validation attributes (`minLength`/`maxLength`/`required`/`type`), `router.push` flow, error semantics, retry (`revision`) mechanism, `clearFinishedAttempt`, abort handling, and every `id`/`name` (`checkout-name`, `checkout-business`, `checkout-email`, `checkout-agreement`, `payment-reference`, **`name="reference"`**) stay byte-identical. If a change would alter behavior, don't make it.
3. **Figures frozen:** all amounts render from `src/content/website-pricing.ts` via `formatNaira` — no retyped or rounded numbers, no new figures. Plan set exactly `brand-site`, `showroom`, `online-store`.
4. **Mechanics copy verbatim where it exists:** "Pay the initial deposit for the {plan.name} package once you've confirmed the project scope with Arcetrix."; "Website care is billed separately. If your project needs additional work or services, Arcetrix will confirm any extra costs in writing."; the agreement sentence. You may add grounded lines; you may not reword these.
5. **`tests/site-smoke.mjs` invariants (read the test first):** on every `/checkout/?plan=<id>` page — the strings **"Deposit due now"** and **"Build balance due"** present, a link to `/checkout/return/` present; unknown plan page — HTTP 200, **no** "Deposit due now", a link with `?plan=brand-site`; `/checkout/return/` — an `<input name="reference">`; both routes — exactly one `<main>` and one `<h1>`, `robots` meta `noindex`, `referrer: no-referrer`, excluded from the sitemap; titles/descriptions stay unique.
6. **`checkout.module.css`:** `.hero`, `.hero h1`, `.hero p` rules stay as-is (not-found.tsx depends on them); keep all existing class exports stable, add new classes additively. Note the file header comment records the not-found dependency.
7. **Theme:** Core-red palette fixed; tokens only, never hard-coded colors; band hero stays `.band`; AA contrast; ≥44px targets (48px primary); reduced-motion support; one primary CTA per screen (the pay button on review; the contact button on the fallback; "Check again" on the receipt).
8. **Copy ownership:** checkout copy stays Arcetrix-voice; no Core/DrinksHarbour framing changes needed here — don't introduce any.
9. **TS strict, no `any`; every file you touch ≤300 lines.** Don't edit files other agents own (`globals.css`, `site-chrome.*`, pricing, policy pages other than via `CheckoutFrame`).

## Verify

1. `npm run typecheck` — must pass.
2. `npm run test:checkout` — must pass (figures + mechanics untouched).
3. `npm run build`, then `npm run test:checkout-integration` — must pass (you touched checkout markup; the compiled handlers are re-exercised).
4. Per `tasks/launch-qa.md`: build, start, and run `ARCETRIX_TEST_URL=… node --test tests/site-smoke.mjs` — all checkout assertions green.
5. Manual at 1440 and 375: sticky summary behavior (desktop only), summary-before-form order on mobile, receipt states distinct, lookup form hint readable, unknown-plan picker intact, focus order sensible.
6. Report: which candidate ideas you adopted/rejected and why, files changed, and each constraint anchor confirmed.
