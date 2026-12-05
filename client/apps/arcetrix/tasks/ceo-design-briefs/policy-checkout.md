# Brief — policy / checkout agent

Working directory: `/Users/mac/Documents/drinksharbour/client/apps/arcetrix`. Read, in order: `CLAUDE.md`, `context/site-structure.md`, `context/theme.md`, `tasks/full-website-launch.md`, `tasks/launch-qa.md`, `tasks/ceo-design-plan.md`, then this brief. **Before coding, read the relevant guides in `node_modules/next/dist/docs/`** (app router, server components, client components, metadata/robots). Then read every file you will touch.

## Files you own (exclusive)

- `src/app/terms/page.tsx`, `src/app/privacy/page.tsx`, `src/app/payments-policy/page.tsx`
- `src/app/checkout/page.tsx`, `src/app/checkout/return/page.tsx`
- `src/components/policy/PolicyPage.tsx`, `src/components/policy/policy.module.css`
- `src/components/checkout/CheckoutFrame.tsx`, `src/components/checkout/PaymentStatus.tsx`, `src/components/checkout/checkout.module.css`
- `src/components/checkout/CheckoutForm.tsx` — **markup/classname/text polish only.** No changes to the fetch call, payload fields, sessionStorage attempt handling, error handling, validation, agreement copy semantics, or button behavior. If in doubt, don't touch it.

## Hard freezes

- **No logic changes**: never edit `src/lib/**` or `src/app/api/**` — not even an import rename they'd require.
- **No figure changes**: all amounts come from `src/content/website-pricing.ts` and are guarded by `tests/website-pricing.test.mjs`; render them as-is.
- Checkout pages stay `robots: noindex` (`robots.ts`/`sitemap.ts` decisions are frozen).
- `PolicyPage`'s props API (`title`, `intro`, `sections: { id, title, body }`) must stay identical — `/support/` renders this component today.

## Goal

The policies are functionally complete but visually bare; the checkout is trustworthy in copy but flat in presentation. Polish both so they feel as designed as the rest of the site — without touching a single behavior.

## Design goals

1. **Policy pages** — improve `PolicyPage` presentation: hero band, on-page index (`aside`) as proper section nav (sticky on desktop, collapsible on mobile), readable measures (max line length), section spacing, and a polished closing contact panel. `#<id>` anchors and section titles must remain (other pages link to `/payments-policy/` etc.).
2. **Checkout review page** (`/checkout/?plan=…`) — give the summary `aside` a strong "order summary" treatment: the `specs` ledger with the deposit row emphasized; clearer separation between one-time build, balance, care and due-now. The unavailable-checkout fallback ("Arrange your deposit") should look intentional, not like an error.
3. **Checkout form** — polish field styling, labels, agreement checkbox affordance, and the error `notice` (role="alert") presentation. Keep `id`s (`checkout-name`, `checkout-business`, `checkout-email`, `checkout-agreement`) — test and journey flows use them.
4. **Return page / `PaymentStatus`** — the three states (success / pending / failed-or-unknown) must be visually distinct at a glance: state icon + heading + next action, using tokens only. Keep the reference display, retry guidance, and all links intact.
5. **CheckoutFrame** — tighten the frame chrome (title, intro, back links) so the hosted Kora handoff feels like the same brand.

## Rules (full list in `tasks/ceo-design-plan.md §4`)

- Theme fixed; tokens only; heroes stay `.band`. WCAG AA, 44px targets, reduced-motion support; the submit button is the one primary CTA on the review screen.
- No invented claims anywhere (these pages carry legal and payment copy — precision beats polish).
- TS strict, no `any`; files under ~300 lines.
- Don't edit `globals.css`, `site-chrome.*`, or any file another agent owns. Note: `src/app/not-found.tsx` imports `checkout.module.css` — do **not** delete or rename any class that file exports today; append if you need new classes.

## Verify

`npm run typecheck` and `npm run test:checkout` — both must pass. If you touched anything checkout-related beyond markup, also run `npm run build` and `npm run test:checkout-integration` after it. Confirm: `/checkout/?plan={brand-site,showroom,online-store}` and the plan-picker path render unchanged, `/checkout/return/?reference=…` states unchanged, policy anchors intact.
