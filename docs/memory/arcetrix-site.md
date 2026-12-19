# Arcetrix company site

The current source is `client/apps/arcetrix`. Start with [its launch decisions](../../client/apps/arcetrix/tasks/full-website-launch.md) and [project README](../../client/apps/arcetrix/README.md).

Arcetrix presents Core as the operations software, DrinksHarbour as the beverage marketplace, and managed websites as each client's own branded channel. Core subscriptions use workspace billing. The company site can collect the 50% kickoff deposit for fixed website packages. The remaining build balance and ongoing care are invoiced separately.

## Design pass (2026-12-05)

A CEO-agent-led redesign of every public page ran under [tasks/ceo-design-plan.md](../../client/apps/arcetrix/tasks/ceo-design-plan.md) — audit, client-attraction strategy, per-agent briefs in `tasks/ceo-design-briefs/`, and a resumable status table. All 9 agents landed; full suite green (typecheck, test:checkout 7/7, build, test:checkout-integration, site-smoke 26/26). Highlights: homepage proof bento of real masked Core screenshots, flow diagram, solution cards; `/core` decomposed with plan hierarchy and 19 screenshot captions; `/support` rebuilt as a help hub; header overflow bug fixed at 761–900px; OG image repaired. The theme palette and all prices/figures were frozen. Deletions are queued in the plan's "Cleanup backlog" until the app is first committed to git (tree is untracked; nothing was deleted). A browser visual pass at 1440/768/375 remains pending (listed in the plan).

## Websites = Core add-on positioning (2026-12-05, owner directive)

The Website Design & Management service is positioned as a **Core add-on** for businesses already running Arcetrix Core. `/websites/` hero: "Already running Core? Add your website." with an "Arcetrix Core add-on" kicker; a full-width Core-spine band section after the hero ("Your Core workspace is the back office. Your website is the front.") states the two grounded flows: products/prices/availability approved per channel out of Core, orders and quote requests back into Core. Formats carry "Into Core" rows and per-card deposit links. The same framing was carried across the homepage offering cards (`offerings.ts`), `/pricing/#websites` intro, `/about/` card, `/contact/` lede, and `context/website-service.md`. Facts, package names, figures and deposit mechanics unchanged (smoke + figure-freeze tests still pass). Full §7 record in the CEO plan.

## Checkout v2 design pass (2026-12-05)

The deposit checkout (`/checkout/` + `/checkout/return/`) got a deeper UX pass (CEO plan §8, brief `tasks/ceo-design-briefs/checkout-v2.md`): a 3-step "how this works" strip, a desktop sticky order summary (guarded so it never traps content), a trust/recovery moment beside the pay CTA, an enriched plan picker (build/deposit/care from `website-pricing.ts` + `/pricing/#websites` link), `arc-web-…` reference-format help on the lookup form, a paid-state "Arrange your project kickoff" CTA to `/contact/?interest=websites`, a calmer hero via an additive `.utilityHero` modifier (shared `.hero` rules untouched for `not-found.tsx`), and fallback card parity. Zero logic changes — fetch/validation/flow/ids byte-identical; figures and mechanics copy verbatim. Suite green after landing (typecheck, test:checkout 7/7, build, checkout-integration, smoke 26/26).

## Public design and channel models (2026-12-18)

The active app is still `client/apps/arcetrix`. See [scene geometry and export settings](../../client/apps/arcetrix/context/hero-design.md) and [current typography](../../client/apps/arcetrix/context/theme.md). The homepage and About use the linked 3D scene. The static renders under `public/art` support reduced motion and carry the visual language into pricing and product cards. The homepage screen tour, just after the hero, uses native keyboard navigation. Existing regional pricing, demo destinations and checkout rules are preserved. Changes are local.
