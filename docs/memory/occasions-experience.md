---
name: Occasions experience
type: project
date: 2026-10-20
updated: 2026-11-23
---

2026-11-06 update: the next occasions improvement round is planned by the
Paperclip CEO under company issue **DRI-18** (`74848846-b14d-4321-b46d-718c3ea60de7`,
assigned to DrinksHarbour CEO, in_progress at handoff). Scope: [occasion] page
handling/process, new engagement mechanics, design + SEO + marketing, and a
post-send chat modal where the customer chats with a HUMAN agent (reuse the
my-account/chat/[id] human thread; the no-AI 410 contract stays). Board wake
comment 7982d112 set priorities. Details and resume points:
docs/superpowers/specs/RESUME-occasion-ceo-plan-DRI-18.md.

2026-11-06 later: DRI-18 is DONE — plan ran through children DRI-19–24
(backend status basis, post-send human chat modal deep-linking
/my-account/chat/[id], saved draft + post-send status + sticky CTA, SEO
quick wins + design polish in commit 9cd03df3). The chat modal lives in
components/Occasions/chat/** with useOccasionThread 10s polling. Follow-up
round "improve the chat functionality" opened as **DRI-25**
(893f7c63-8c0a-46c5-9f4b-d59482c9c58a, CEO) and is DONE: children DRI-26
(server: after-cursor incremental reads, lastCustomerReadAt read marks,
customerUnreadCount in conversationRepository.list — 8/8 occasionConversation
tests), DRI-27 (UX pass, commit 541a0c9f: optimistic send, Enter/Shift+Enter
with touch/IME guard, all five status states incl. delivery_failed, WAT day
grouping, title flash, 401 return path — 16/16 postSendChat tests), DRI-28
(integration, commit b99789f2: incremental polling with full-read fallback,
canonical ConversationList + account-nav unread badges — plus 9/9
customer-chat, 2/2 occasions, 4/4 occasionsDraft). CEO verification run
2026-11-06T14:23Z; board 8-point audit delivered in full. Resume:
docs/superpowers/specs/RESUME-occasion-chat-improve-DRI-25.md.

2026-11-09 update: next round opened as **DRI-41**
(5ace937b-5fbb-447c-a7e1-800b1e11cc06, CEO, in_progress at handoff):
WhatsApp-style redesign of the /my-account/chat surfaces + upgrade of the
existing admin staff module (client/apps/admin/src/app/shared/occasion-requests
under app/(hydrogen)/occasion-requests) into a WhatsApp-Web-like staff inbox.
Honest-ticks rule (staff read ticks need lastStaffReadAt — CEO decision),
burgundy over WhatsApp grammar, governance contracts preserved. Resume:
docs/superpowers/specs/RESUME-occasion-chat-whatsapp-DRI-41.md.

User requested /occasions design and functionality improvements. New platform
components/Occasions folder provides burgundy/Fraunces hero, decorative inline
SVG, four guide/plan cards, bulk entry, selected catalogue links, enquiry brief
and delivery/trust FAQs. Page SEO identity remains unchanged.

Brief helper: lib/occasionBrief.ts. Required occasion/city; optional Lagos-time
calendar date, positive integer guests, positive NGN budget and bounded notes.
Prepare only creates a preview; explicit WhatsApp link opens a draft. Edits clear
stale drafts; Clear brief resets. No send, storage or PII analytics. EnquiryLink's
new optional label preserves its original default and click-intent tracking.

196 platform tests, scoped lint, final build and sequential type check passed.
Actual component + built CSS inspected at mobile/desktop widths, no overflow.
Global span reset shrank the hero accent; semantic em fixes inherited sizing.
Inputs use 16px on mobile to avoid automatic field zoom. No backend changes.
Preview server/tab closed and viewport reset. No commit/push/deployment/message.
Preserve unrelated dirty checkout work.
Resume: docs/superpowers/specs/RESUME-occasions-experience.md.

Wedding continuation extends shared brief with optional fixed occasion/context,
title and clear callback. Defaults unchanged. Mobile root is 14px, so text-base
was insufficient for 16px input text; explicit text-[16px] now fixes it.
See docs/memory/wedding-experience.md for this continuation's evidence.

## 2026-11-09 — DRI-41 WhatsApp-style chat redesign + staff chat inbox

Customer `/my-account/chat` list+thread+PostSend family now share
`components/chat-ui/` primitives (burgundy WhatsApp grammar, static wallpaper,
time+ticks inside bubbles, sticky caller header). Honest ticks: double check
only when the server watermark `lastStaffReadAt` (new DRI-26-mirror field,
written by the open-pane staff poll) covers the message; otherwise a single
"Sent." check. ConversationList rows = avatar + occasion + reference + activity
time + server unread badge. Admin `/occasion-requests` is now a two-pane
WhatsApp-Web-like staff inbox: row queue (status chips, unread badge from
`customerUnreadCount`, activity/response-target columns) + in-place
RequestDetail (`?id=` + replaceState, deep links intact). Staff panel polls
the DRI-26 incremental contract via `staff-history.ts`; the initial read is
the staff read mark. Admin list gains additive read-receipt aggregates; no new
endpoints; governance (draft→approve, AI drafts private, external channels,
no order writes) untouched. Suites: platform customer-chat 10/chat 16/occasions
drafts, admin 11 module tests; types + lint clean; visual evidence at
320/390/1280 (0 overflow) with both tick states; server
`__tests__/occasionConversation*.test.js` green. Global battery + evidence:
docs/superpowers/specs/RESUME-occasion-chat-whatsapp-DRI-41.md.

2026-11-15. The hub hero now leads with Shop by occasion. The wedding,
house-party and gifting cards use their storefront photographs and direct
shopping calls to action. Corporate events, guide chips and the shared
brief are still reachable from the hub. The marketplace homepage and
primary desktop navigation and mobile menu expose the hub, while the storefront
breadcrumbs lead back to it. The hub keeps its canonical URL and its
sitemap date reflects this change.


2026-11-23 marketing/SEO/sales implementation: all 13 routes now have explicit
buying handoffs, parent brief anchors, unique topic snippets and shared occasion
social previews. Corporate has approved public offer shopping; gift forms use
recipient requirements and exclude legacy guest counts. Accepted request receipts
emit consent-aware, non-PII generate_lead events. Detailed brief/search baseline:
`docs/marketing/occasion-conversion-2026-11-23.md`; resume/verification:
`docs/superpowers/specs/RESUME-occasion-marketing-sales.md`. No commit or deployment
requested for this pass; preserve the substantial unrelated working-tree edits.

## Homepage slider — 26 November 2026
The marketplace homepage places `OccasionHomeLinks` after `HomeFlashSale` and before `HomeSections`. Three server-rendered slides reuse the gifting, wedding and party guide photos and links. Native scroll snap, labelled controls and previous/next arrows support manual navigation. Motion follows the user's preference. The block remains scoped to the main marketplace.

## Occasions wizard restructure — 28 November 2026

User-requested restructure of `/occasions` around a drinks.ng-calculator-inspired
multi-step planner. Design: `docs/superpowers/specs/2026-11-28-occasions-wizard-design.md`;
plan: `docs/superpowers/plans/2026-11-28-occasions-wizard.md`.

What shipped (working tree only — NOT committed; the tree carried substantial
unrelated dirty edits and staging the shared files would have swept them in):

- Hub order is now hero → static "How the planner works" explainer
  (`wizard/PlannerExplainer.tsx`, server component) → wizard band
  (`wizard/OccasionWizard.tsx`, carries `id="occasion-planner"`) → explorer
  cards (cards only; the hub no longer embeds OccasionChatPlanner) →
  buying steps → help. Hub metadata/canonical unchanged.
- Wizard steps: event (occasion chips/city/date, reuses `occasionBrief`
  validation) → guests (guests 1–999, hours 1–12, pace Relaxed/Mixed/Lively
  with transparent 0.75/1/1.25 multipliers) → categories (five shared
  `OCCASION_DRINK_LABELS` chips) → build (drinks.ng's plan-mode branch:
  "Suggest quantities for me" reuses the deterministic
  `GuestDrinkCalculator` math via `lib/wizardQuantities.ts`
  (`computeSuggestions`, parity at mixed pace, case rounding; "I already
  know my bottles" mounts the bottle-list picker through
  `wizard/steps/BottleListPicker.tsx`) → extras & notes (add-on chips,
  preferred/avoided brands, budget, notes) → review (pre-fills the existing
  `OccasionRequestForm` through `writeOccasionDraft('general', …)` written
  synchronously before the step mounts; sign-in gate, UUID idempotency,
  receipts, PostSendChat modal all reused unchanged).
- Quantity-only estimate sidebar (`wizard/EstimateSidebar.tsx`): desktop
  sticky aside, mobile sticky bottom bar + breakdown sheet; no currency
  anywhere in the planner; budget stays a stated input.
- `lib/wizardState.ts` (reducer, per-step validation, sessionStorage
  `drinksharbour-occasion-wizard` incl. step pointer, re-validated reads),
  `lib/wizardQuantities.ts` (configs registry: weddings/corporate/
  house-parties; gifting/bulk get honest no-config notes; gifting keeps
  guests out of the payload — folded into notes as "Recipients: N"),
  `lib/wizardBrief.ts` (`wizardNotes` composition, `wizardDraftPatch`).
- Deep links: occasion cards and the bulk band link
  `/occasions?occasion=<id>#occasion-planner`; the wizard reads the param
  once on mount. "Start a brief" became "Start this plan" on OccasionCard.
- Consent-aware funnel events in `lib/commercialEnquiry.ts`:
  `trackWizardStep` (wizard_start/wizard_step, step id only) and
  `trackWizardComplete` (allowlisted occasion_type); failures swallowed.
- `OccasionRequestForm` gained an optional `sectionId` prop (default
  `occasion-planner`) so the hub band and the embedded form don't duplicate
  the id; every existing caller is unaffected.
- Governance preserved: no AI, no price math, no order writes, public
  mode=occasion 410 untouched, subpage planners untouched.
- Verification: `npx tsc --noEmit` clean; lint 0 errors (remaining 54
  warnings pre-date this pass); suites green — lib 13 + hub 6 (incl. a full
  jsdom wizard walk-through asserting zero fetch calls before the explicit
  submit and the pre-filled city) + occasionsDraft/postSendChat/corporate/
  gifting/house-parties/weddings batteries = 85 pass, 0 fail. Live dev
  server smoke check of `/occasions` confirmed the explainer, wizard band,
  quantity-only estimate and deep-linked cards render.
- Files: `components/Occasions/wizard/**` (OccasionWizard, wizardSteps,
  EstimateSidebar, PlannerExplainer, steps/{EventStep,GuestsStep,
  CategoriesStep,BuildListStep,BottleListPicker,ExtrasStep,ReviewStep}),
  `lib/{wizardState,wizardQuantities,wizardBrief}.ts` + their `.test.cjs`,
  `app/occasions/page.tsx`, `components/Occasions/{OccasionsExplorer,
  OccasionCard,OccasionRequestForm}.tsx`, `occasions.test.cjs`,
  `lib/commercialEnquiry.ts`.

## Drinks.ng v2-calculator pass — 28 November 2026 (later)

User reviewed nine drinks.ng `/calculator` v2 screenshots and asked to adopt
the ideas. Adopted (all quantity-first, governance unchanged):

- **Adults/children split** (real logic): `WizardState.children`,
  `CalcRow.alcoholic` flags on the weddings/corporate/house-parties configs;
  `computeSuggestions(config, guests, hours, pace, children)` plans alcoholic
  rows against adults only and non-alcoholic rows against all guests; children
  validation (0 ≤ children ≤ guests; gifting skips hours+children). Sidebar
  and review summary show the adults/children split.
- **Budget as a range**: `BUDGET_RANGES` bands (Under ₦250k → Over ₦10M)
  chosen on the event step; the band travels into the brief notes
  ("Budget range: …"), the request form's budget field stays empty. Free
  naira input removed from the wizard (no computed money anywhere).
- **Category cards**: icon, per-card "Recommended ≈ N" preview computed from
  the same deterministic math, and a **"Let our team decide"** band that
  applies `defaultCategoriesFor(occasion)` — a deterministic popular mix
  (`WIZARD_DEFAULT_CATEGORIES`), explicitly not AI.
- **Plan mode**: RECOMMENDED badge on "Suggest quantities for me"; trust
  strip under the build step (authenticity guarantee + delivery links).
- **Steppers** replace raw number inputs on guests/children (accessible
  −/+ with min/max); "N people" badge; adults derived live.
- **Sidebar**: "Updates as you plan" tag and an alcoholic vs non-alcoholic
  bottle split bar (uses `row.alcoholic`).
- **Review step**: event summary card with Edit jumps (`onGoTo`), drinks
  summary with suggested-total + `bottleSummary`, budget range line.
- **Shell**: "Step N / 6" badge in the wizard header.
- Reassurance copy ("You can customise everything later") on event and
  guests steps.

Deliberately NOT adopted from drinks.ng v2: naira totals/savings/cost
breakdown, add-to-cart/checkout, contact collection mid-wizard (ours asks at
review; contact never enters drafts), gender sliders (per-category shares
already cover the split), extras From-prices, "customers also added" product
upsells.

Verification: `tsc --noEmit` clean; lint 0 errors; 85/85 tests (lib 13,
hub 6 — walkthrough now sets children + budget range, asserts "Let our team
decide", the 50 adults/10 children split and the budget-range line; all
occasion/chat/weddings batteries green); live dev-server SSR confirmed the
badge, range select, customise-later note and sidebar tag. Still uncommitted
(same unrelated-dirty-tree reason as the first pass).

## Guests-step faithful rebuild — 28 November 2026 (later still)

User sent the drinks.ng v2 Step-2 screenshot and asked to implement it
properly. The guests step now mirrors it:

- **Adults/children percentage steppers** — "Adults (18+) · 90%" and
  "Children (under 18) · 10%" labels update live; the two steppers **trade
  within a fixed total** (user decision, 28 Nov): adults +1 takes one from
  children and vice versa, the "N people" badge never changes, each stepper's
  + disables when its side hits the total. Typing respects the same rule; the
  first entry seeds the total. `WizardState.guests` remains the total; adults
  stay derived.
- **Gender mix (adults)** slider — men/women % with counts, 10-icon arrays
  (PiUserBold), and an SVG donut; `WizardState.menPct` (default 50, 5-step).
- **Drink preference (overall)** slider — alcoholic vs non-alcoholic big %
  figures; `WizardState.alcoholPct` (default 60, 5-step).
- Both sliders are **stated facts for the human team** (brand/balance
  decisions), NOT computed into quantities — they travel into the brief
  notes as "Adult gender mix: N% men / N% women" and "Drink preference:
  about N% of guests likely to drink alcohol" (clamped 0–100). This keeps
  the deterministic-math contract intact.
- Gifting keeps the single recipients stepper (sliders/pace/hours hidden);
  hours stays on this step because our math needs it (drinks.ng v2 hides
  it; we must not).
- Verification: lib 13 + hub 6 walkthrough (asserts wizard-men=50,
  wizard-alcohol=60 defaults and both brief lines) + full batteries =
  85 pass / 0 fail; tsc clean; lint 0 errors; still uncommitted.

## Estimate re-seed fix — 28 November 2026 (latest)

User reported the estimate sidebar not recalculating when steppers change.
Root cause: `suggested` was seeded once (BuildListStep effect filled only
missing ids), so the sidebar's `suggested[id] ?? math` kept showing stale
numbers after guests/children/hours/pace changed. Fix: the shell owns
seeding — a `mathKey` effect (`occasion|guests|children|hours|pace`)
**replaces `suggested` wholesale with fresh `computeSuggestions` output**
whenever any math input changes; BuildListStep's own seed effect was removed
(it only reads `suggested` with the raw math as fallback now). Manual stepper
adjustments apply to the current input state and are replaced the moment an
input changes — matching the "Updates as you plan" promise.

Walkthrough proof: corporate, 51 adults / 9 children, hours 4 → beer ≈ 168;
changing hours to 6 must flip the sidebar to ≈ 216 and drop ≈ 168 (both
asserted in `occasions.test.cjs`). 85/85 green, tsc clean, lint 0 errors;
still uncommitted.

## Top-categories ordering — 28 November 2026 (latest)

User asked the categories step to lead with the **top categories instead of
the plain type order**. `topCategoryIds(occasion)` (lib/wizardQuantities.ts)
derives them deterministically from the popular config rows via
CATEGORY_TO_ROWS (corporate → beer, spirits, alcohol-free; weddings → toast,
wine, beer, alcohol-free; gifting/bulk → none). CategoriesStep now renders
popular-backed cards first with a POPULAR badge; the rest keep the generic
type order. "Let our team decide" (defaultCategoriesFor) is unchanged.
86/86 tests (new unit test + walkthrough asserting the first card is the
badged top category and Wine follows unbadged), tsc clean, lint 0 errors;
still uncommitted.

## Fine-grained categories — 28 November 2026 (latest)

User asked the wizard's categories to be drinks-level (red wine, white wine,
sparkling wine, champagnes, gin, vodka, tequila, non-alcoholic, etc.) instead
of the five generic types. New `lib/occasionCategories.ts` defines an
18-entry catalog (champagne, sparkling wine, red wine, white wine,
beer & lager, gin, vodka, tequila, whisky, liqueurs, cocktails, soft drinks,
water, juice, malt drinks, energy drinks, mixers & bitters), each mapped to
one of the five generic planning groups.

Design decision (honest math): the deterministic quantity math still runs on
the generic group rows — a customer picking Red AND White wine sees one wine
estimate, not two invented half-quantities. The fine names reach the team:
notes gain "Selected categories: Red wine, White wine, Gin, Tequila" and the
review summary lists them; the request payload keeps the five-id
`preferences` contract (`toGroupPreferences`) because the staff-side
generation (`occasionList.service.js` labels map) only understands the five
ids. Legacy drafts carrying generic ids upgrade to representative fine
cards in the sanitizer. `topCategoryIds` now returns fine ids whose group
has a popular row (catalog order within groups); "Let our team decide"
defaults are fine ids (weddings → champagne, red wine, beer, soft drinks;
corporate → beer, gin, soft drinks; …). CategoriesStep renders the catalog
with per-category icons and Popular badges.

Verification: 88/88 tests (16 lib incl. fine→group payload/notes mapping and
legacy-draft upgrade, hub 6 incl. Gin card presence + 'Selected categories'
at review), tsc clean, lint 0 errors; still uncommitted.

## Fine-level estimate (sidebar + build step) — 28 November 2026 (latest)

User clarified with a sidebar screenshot: "this part" should use the fine
categories, not group rows. New `fineLines(config, selection, occasion,
guests, hours, pace, children)` in lib/wizardQuantities.ts splits each group
row's quantity **evenly across the selected fine categories** (catalog order,
largest-remainder — the sum always equals the group total; one selected
drink takes the whole group quantity). Every line carries the fine label,
an `alcoholic` flag (for the split bar), the group's case-rounding `step`
for its stepper, and math copy that says the team refines the exact brands
and split. Before any selection the sidebar previews the group rows
(`previewLines`), so the early steps still show a useful estimate; after
selection it shows the fine split.

Effects: the shell re-seeds `suggested` keyed by fine id (mathKey now
includes the selection), the build step lists one stepper per selected
drink ("Red wine ≈ 18", adjustable in case-round steps), and "Add all
suggestions" adds one bottle-list line per fine drink (name = the fine
label, e.g. "Red wine") so the team sees the split. Tests: sum-preservation
(18+18=36 wine; 2+1+1 spirits; 64×3=192 non-alcoholic), single-drink
full-quantity, case-step, uncovered champagne on house-parties, zero-guest
guard. 90/90 green, tsc clean, lint 0 errors; still uncommitted.

## All-top-categories defaults — 28 November 2026 (latest)

User asked that weddings, corporate and house-parties carry ALL the top
categories. `defaultCategoriesFor(occasion)` ("Let our team decide") now
returns `topCategoryIds(occasion)` whenever a calculator config exists, so
the full popular mix is applied in one tap — weddings: champagne,
sparkling wine, red wine, white wine, beer and the whole non-alcoholic
set; corporate: beer, all six spirit picks and the non-alcoholic set;
house-parties: beer and the non-alcoholic set. Gifting and bulk keep their
considered hand-picks (no config to derive from). 90/90 green, tsc clean,
lint 0 errors; still uncommitted.

## Universal catalog + full-set defaults — 28 November 2026 (latest)

User final call: ALL occasions share the same drinks catalog and "Let our
team decide" applies the whole set everywhere. Changes: `syrups` joined the
non-alcoholic group (19 fine cards now: champagne, sparkling wine, red
wine, white wine, beer & lager, gin, vodka, tequila, whisky, liqueurs,
cocktails, soft drinks, water, juice, malt drinks, energy drinks, mixers
& bitters, syrups); `defaultCategoriesFor` returns the full catalog for
every occasion (weddings, corporate, house-parties, gifting, bulk, empty) —
the per-occasion popular derivation now only drives card ordering and
POPULAR badges, not the defaults. For non-calculator occasions (gifting,
bulk) the selected cards still travel as preferences/notes; quantities
simply come from the team. 90/90 green, tsc clean, lint 0 errors; still
uncommitted.

## Standing full-catalog selection — 28 November 2026 (latest)

User screenshot showed the event-step sidebar still listing group rows
(Champagne/Red wine/Gin/Soft drinks) — "still wasn't changed". Root cause:
the fine split only applied AFTER category selection, and selection started
empty. Fix: `initialWizardState.categories` is now the **full catalog on
every occasion** (`ALL_FINE_CATEGORY_IDS`), so the sidebar shows all 19
drinks with their even-split quantities from step 1 (e.g. Champagne ≈ 15,
Sparkling wine ≈ 15, Red wine ≈ 18, White wine ≈ 18, Beer & lager full, each
spirit ≈ 1, the non-alcoholic set ≈ 27–28 each). The categories step opens
with every card selected; customers can deselect and "Let our team decide"
restores the full set. Consequences handled: `hasWizardProgress` ignores the
full standing set (narrowing counts, defaults don't) so fresh visits don't
show a false "restored plan" chip; the storage sanitizer restores the full
set when nothing valid was stored; `wizardNotes` emits the "Selected
categories:" line ONLY when the selection differs from the full set (a
full-set brief is already covered by the five payload groups and would
waste the 500-character notes budget); the pre-selection group preview
(`previewLines`) remains as a fallback for a fully-deselected step.
Walkthrough now asserts every card starts selected, Syrups is offered, the
build step lists fine lines (Red wine), and the review sidebar shows the
post-trade beer quantity (51 adults → 217 drinks → ≈ 240 case-rounded).
90/90 green, tsc clean, lint 0 errors; still uncommitted.

## Guests-step clicks drive requirements and the table — 29 November 2026

User asked that the requirements (bottle list) and the estimate table respond
to the age/gender/preference clicks. Two gaps closed:

1. **Gender mix now nudges the table.** `CalcRow.lean` ('male' for beer rows,
   'female' for wine rows across weddings/corporate/house-parties configs);
   `computeSuggestions(..., menPct)` scales leaned rows by
   1 ± (genderMix−50)/100 (0.5–1.5 range, exact parity at an even split, math
   copy shows "gender ×1.3" when ≠1). Transparent heuristic — the team still
   refines the balance; guests-step copy says so.
2. **Requirements stay in sync with the table.** Bottle-list lines added from
   "Add all suggestions" are marked `fromSuggestions` (BottleChoice/
   BottleListItem optional flag); "Add all" now REPLACES the auto set (no
   more quantity doubling on repeat clicks; manual/catalogue lines untouched,
   20-line cap kept). On every math change the re-seed effect also calls
   `syncSuggestedItems(items, fresh)` (lib/wizardBrief.ts): auto lines take
   the fresh quantity and deselected drinks drop out — manual lines pass
   through untouched. So after any adults/children/preference/pace/gender
   click, the requirements and the estimate table agree.

Walkthrough proof: after the trade, sliding the men slider to 80% flips beer
from ≈ 240 to ≈ 288 live ((51×60%×1.3)/100 = 40 served × rate 7 → 288) and
the brief carries "Adult gender mix: 80% men / 20% women". New unit tests:
lean parity at 50/50, male-heavy (beer 144, wine 24), female-heavy (beer 72),
non-lean rows untouched, and syncSuggestedItems (fresh quantity, deselected
drops, manual untouched, no-auto passthrough). 93/93 green, tsc clean, lint
0 errors; still uncommitted.

## Drink preference drives the estimate — 28 November 2026 (latest)

User asked for the drink-preference slider to affect the estimate (it was a
stated brief fact only). `computeSuggestions` gained an `alcoholPct` param:
alcoholic rows are planned against the **drinker pool** — adults × stated
preference — while non-alcoholic rows stay planned against every guest
(children included). At 100% the numbers are exactly the previous math
(parity); the default 60% scales them accordingly; 0% zeroes every alcoholic
row while keeping water/soft coverage. The math copy shows the pool ("60% of
51 adults (≈ 31 drinkers) · 40% with beer · …"), `fineLines`/`previewLines`
and the CategoriesStep previews pass the preference through, the re-seed
mathKey includes it (so moving the slider recalculates live), and the
sidebar header reads "… · N% drinkers". GuestsStep copy now says the
alcoholic quantities scale with the slider.

Walkthrough proof: at the 60% default beer is ≈ 96; sliding to 100% flips it
to ≈ 168 live; hours 6 → ≈ 216; the adults trade → ≈ 240; and the brief
carries "about 100% of guests likely to drink alcohol". New unit tests:
parity at 100%, 60% scaling (beer 72, wine 24), zero-preference behaviour,
composition with the children split, and the fineLines split at 60%
(12+12). 91/91 green, tsc clean, lint 0 errors; still uncommitted.

## Sidebar lists every category — 29 November 2026

User asked the estimate sidebar to carry all the drinks from the categories
grid. Changes: `fineLines` now floors every selected drink at 1 bottle when
the group plan can cover it (largest remainder above that floor, sum always
preserved — e.g. 8 spirits across 6 picks = 2,2,1,1,1,1); the shell no
longer filters zero lines, so the sidebar mirrors the categories step
one-for-one (a 0 share only appears when the group plan is smaller than the
member count, e.g. a tiny spirits plan across 6 picks); and the sidebar rows
gained the per-category icons via a shared `wizard/categoryIcons.ts` (also
used by the categories grid, so the two lists match visually).
91/91 green (new min-floor test: 8 across 6 → 2,2,1,1,1,1, sum 8), tsc
clean, lint 0 errors; still uncommitted.

## Live drinks.ng walkthrough — 28 November 2026 (latest)

Drove the live drinks.ng /calculator in a headless browser (Playwright),
past its two blocking gates, through all steps, with screenshots and DOM
dumps (`/tmp/opencode/dn-walk.md`, dn-*.png). Confirmed behaviours and how
they map to our wizard:

- **Two blocking gates before the planner**: age 21+ ("Are you over the age
  of 21?") then gender ("Are you male or female?") — both must be answered
  before anything renders. Deliberately NOT replicated: blocking gender
  gating is hostile; our gender mix is a slider inside the guests step, and
  our alcohol notice is 18+ (Nigerian law) rather than their 21.
- **Step 1 requires the event date** ("Choose your event date." blocks
  advance). Ours stays optional by design (occasionBrief rule) — more
  accommodating, the team can plan without a fixed date.
- **Step 3 requires ≥1 category** before Next Step (silent). Ours shows the
  honest validation message instead.
- **Step 4 (plan mode) requires full contact details to advance** ("Please
  complete your details to continue"). Deliberately NOT replicated: ours
  asks contact at review, inside the sign-in-gated request form (contact
  never enters drafts).
- Everything else matched what we already built from the screenshots:
  percentage adults/children steppers, gender-mix slider with counts, drink
  preference slider, per-card "Recommended N", POPULAR badges, plan-mode
  branch with RECOMMENDED badge, sidebar with recommended quantities and
  actions, per-category products in the build step.
- Adopted in this pass: the **persistent trust band** under the wizard
  (drinks.ng shows "100% Secure / 98% On-time / 4.8 / 5 / 12,000+ events"
  under every step) — ours: same-day Abuja delivery, authenticity checked
  seller-by-seller, human reply in about 30 minutes, links to the
  authenticity guarantee and shipping info. The per-build-step trust strip
  was removed in favour of the wizard-wide footer band.
- Their "Estimated Savings 7%" and add-to-cart stay non-replicable (price
  math / checkout are outside our occasions contract).

Verification: 90/90 tests, tsc clean, lint 0 errors; still uncommitted.

## Wedding drink list + planning-detail guests input — 29 November 2026

User asked (with a wedding sidebar screenshot) to add sparkling wines,
tequila, white wine, rum, scotch/bourbon (whisky) to the wedding estimate
list and calculation, and a number-of-guests input to the planning detail.

- **Rum** joined the catalog (19 fine categories now; icon PiIslandBold) and
  **Whisky** was relabelled "Whisky (Scotch & bourbon)". Sparkling wine,
  white wine and tequila were already in the catalog and in the wedding
  calculation via the toast/wine/spirits group rows — the screenshot's
  shortened list was a narrowed session selection, not a catalog gap.
- **Planning detail guests input**: the review step's event-summary card now
  carries a compact "Number of guests" stepper (shared Stepper exported from
  GuestsStep). Changing it synchronously writes the occasion draft and then
  patches state, so the sidebar table, the requirements list and the request
  form all follow: children clamp to the new total, the estimate recalculates
  (mathKey includes guests), suggestion-derived requirements re-sync, and the
  form re-restores its plan fields via the new `draftSignature` prop on
  OccasionRequestForm (contact details are not in the draft, so typed
  name/email/consent survive the re-restore).

Walkthrough proof: after the trade and the 80% men lean, changing the
planning-detail guests to 80 flips the summary to "71 adults, 9 children",
beer to ≈ 408 ((71×60%×1.3)/100 = 55 served × rate 7 → 408 case-rounded) and
the request form's guests field follows to 80 — still zero network sends
before the explicit submit. 93/93 green, tsc clean, lint 0 errors; still
uncommitted.

## Documentation-driven update — 29 November 2026 (latest)

The user supplied a full live review of drinks.ng's event planner (8/8 steps,
gates, per-step data, issues found, and their DrinksHarbour adaptation
proposal: a Smart Event Planner across 8 stages plus 10 improvements).
Governance-filtered updates implemented in the occasions wizard now:

- **Venue field** on the event step (their step 01 collects venue) → travels
  in the brief notes as "Venue: …" and shows in the review event summary.
  Session-sanitised (120 chars) and counts as plan progress.
- **Event services expanded** to drinks.ng's services list (as notes-driven
  chips, never priced): ice & chilling, glassware, gift packaging, serving
  staff & bartenders, event setup & canopies, tables & chairs, DJ &
  entertainment.
- **Responsible-planning nudge** (doc improvement #9): the categories step
  warns when no alcohol-free category is selected ("Every celebration needs
  water and alcohol-free choices…").
- **Review drinks summary now shows the alcoholic/non-alcoholic split bar
  computed from the actual selections** — the doc flagged drinks.ng's bug
  where the chart kept the original 60% preference regardless of selections.
- **Post-receipt follow-up hints** (their step-8 add-ons, made chat-driven):
  after a receipt, a "Planning more?" line lists welcome-cocktail station,
  extra ice, VIP champagne table, after-party top-ups — asked in the chat,
  never a cart.
- Already-correct vs the doc: step validation (their contact bypass via the
  progress indicator can't happen here — our rail validates), pack-size
  awareness (case rounding), responsible defaults (water/soft rows, 18+).

Deliberately deferred (their bigger recommendations — marketplace/business-ops
scope beyond occasions): live product prices and cart (price math and order
writes are outside the occasions contract), multi-vendor fulfilment, formal
quotation templates, multi-event accounts, admin-configurable calculation
rules, and a separate event-services marketplace. These belong to the
business-operations workspace; the wizard hands off to the team and to /shop.

Verification: 93/93 tests (venue round-trip, venue in notes, extended
extras), tsc clean, lint 0 errors; still uncommitted.

## /events — the Smart Event Planner (procurement channel) — 29 November 2026

Built the doc's dedicated event-procurement channel as a new marketplace
surface, distinct from the /occasions enquiry funnel (that contract stays
intact: no price math, no order writes). /events is the priced, cart-capable
counterpart the review asked for.

- **Route**: `app/events/page.tsx` (server, metadata + sitemap entry at 0.7).
- **Shell**: `components/Events/EventPlanner.tsx` — 8-stage state machine
  (info → guests → requirements → method → products → services → review →
  done) with a sticky "Your plan" sidebar, session resume, and named saved
  plans (localStorage, capped at 12).
- **Stages**: `components/Events/stages/Event{Info,Guests,Requirements,
  Method,Products,Services,Review,Done}Stage.tsx` + shared
  `components/Events/stageProps.ts` + shared `wizard/categoryIcons.ts`.
- **State**: `lib/eventPlannerState.ts` — per-stage validation (date and
  contact rules from the doc: date required at info; budget is a plain
  naira number), guest profile (adults/children %, gender, preference),
  full-catalog standing selection, planning mode (self vs recommended).
- **Marketplace connection**: `lib/eventOffers.ts` — tagged live-offer
  loader over the shop search API (in-stock, purchasable, NGN), fine
  category → shop slug mapping, largest-remainder allocation of each
  category's deterministic requirement across its live offers (sum
  preserved, 1-bottle floor when the requirement covers the offers),
  NGN subtotals and the budget tracker (on-track / over warnings).
- **Ordering & sourcing**: Done stage wires the REAL platform pipes —
  "Add priced lines to cart" through CartContext.addToCart (real product
  objects), and "Send plan to the sourcing team" through
  ProcurementContext.addItems (specification lines for categories without
  live offers; sign-in gated with a login link). No new APIs.
- **Live pricing caveat shown**: "final total confirmed at checkout."

Tests: `lib/eventOffers.test.cjs` (allocation/subtotals/budget/group
mapping), `lib/eventPlannerState.test.cjs` (stage gates incl. required
date + plain-naira budget, standing-selection progress rule, session
resume, saved multi-event plans), `components/Events/events.test.cjs`
(page SSR with provider mocks + sitemap entry). 102/102 green across the
whole battery (occasions + weddings + events), tsc clean, lint 0 errors;
still uncommitted.

## Info-stage restructure — 29 November 2026 (later)

User asked: guests + event type on stage 1, and no estimate sidebar on the
info stage. Done: EventInfoStage now carries the event-type chips AND a
"Number of guests" stepper (shared Stepper from the occasions wizard; children
clamp to the new total); the info gate validates guests (1–9999) as well as
type/city/date; the guests stage keeps the adults/children trade, hours, pace
and sliders; and the "Your plan" sidebar (estimate) is hidden on the info
stage (single-column layout there, sidebar returns from guests onward).
Page test updated to assert the guests stepper and the sidebar's absence.
102/102 green, tsc clean, lint 0 errors; still uncommitted.

## Occasions wizard info-stage restructure — 29 November 2026 (later)

User corrected me with screenshots: the guests count + sidebar change was
meant for the /occasions wizard, not only /events. Applied the same
restructure there: the occasions EventStep now carries a "Number of guests"
stepper (shared Stepper, id wizard-event-guests; children clamp to the
total), the event gate validates guests (1–999) alongside occasion/city/date,
the guests gate keeps children/hours (guests already gated), and the
"Your estimate" sidebar is hidden on the event step (single-column layout;
it returns from the guests step onward). Walkthrough updated: guests typed
on the event step, then children/hours on the guests step; all quantity
asserts (≈96 → ≈168 → ≈216 → ≈240 → ≈288) unchanged. wizardState gate test
updated (initial errors = occasion, city, guests; the event-gate assert
carries guests; the guests gate no longer re-asserts the count). 102/102
green, tsc clean, lint 0 errors; still uncommitted.

## Occasion dropdown + extended celebrations — 29 November 2026 (later)

User asked for the occasion picker to be a dropdown (drinks.ng-style select)
covering the different celebrations that need our services. Implemented:

- `lib/occasionBrief.ts` gained `EXTENDED_OCCASION_LABELS` (the five guide
  occasions plus traditional wedding, engagement, birthday, anniversary,
  graduation, baby shower, naming ceremony, funeral/memorial, religious,
  festival/concert, product launch, conference, other), `isExtendedOccasion`
  and `occasionLabel(id)`. `prepareOccasionBrief` validates against the
  extended set and composes the label via `occasionLabel`.
- Both wizard dropdowns (occasions EventStep and /events EventInfoStage)
  render a grouped select: "Guided occasions" (the five) + "More
  celebrations" (the extended set).
- Types widened honestly: WizardState.occasion and EventPlanState.eventType
  are strings validated by `isExtendedOccasion`; OccasionRequestForm's
  occasion prop, occasionReturnPath, journey copy and the analytics
  allowlists fall back to general copy / "other" for extended ids (the five
  remain the deep-linked surfaces). The request payload keeps occasion as a
  string — the backend model already stores a string.
- Extended occasions have no calibrated serving configs — the occasions
  build step keeps its honest no-config note and /events keeps the sourcing
  fallback; no invented math.

Tests: walkthrough asserts the dropdown value and the extended options;
saved-plan ids made collision-safe (two saves in one millisecond used to
replace each other). 102/102 green, tsc clean, lint 0 errors; still
uncommitted.

## Custom occasion dropdown — 29 November 2026 (later)

User asked for a designed dropdown rather than the plain native select.
New `components/Occasions/wizard/OccasionSelect.tsx` (shared by the occasions
EventStep and the /events EventInfoStage): a trigger styled like the other
form fields (occasion icon, selected label, rotating chevron, red border on
error), a grouped dropdown panel (Guided occasions / More celebrations) with
hover/selected states and check marks, keyboard support (arrows, Enter,
Escape), outside-click close, aria listbox semantics, and a hidden input
carrying id/value for anchors and tests. jsdom walkthrough asserts the
hidden-input value, opens the dropdown and finds the extended options by
`data-occasion-option`. 102/102 green, tsc clean, lint 0 errors; still
uncommitted.

## Occasion-profile presets + sidebar scoping — 29 November 2026 (latest)

User asked that the sections after the event step share the total guests
automatically by occasion type (adults/children, gender mix, drink
preference), and that the estimate sidebar stay off the guests part too.

- `OCCASION_PROFILES` / `occasionProfileFor(id)` (lib/occasionBrief.ts):
  per-occasion guest-profile presets — e.g. weddings 90/10 adults-children,
  50% men, 60% drinkers; corporate 100/0, 55% men, 65%; baby shower 80/20,
  30% men, 30%; naming ceremony 75/25, 40% men, 30%; house parties 90/10,
  55% men, 75%. Unknown ids fall back to "other".
- Both wizards watch the occasion/event-type change (a ref-guarded effect)
  and patch children (clamped to the total), menPct and alcoholPct from the
  preset — the guests steps then show the shared split with a "Shared for
  {occasion} — adjust anything" note. The /events sidebar is also hidden on
  the guests stage now (consistency with occasions).
- The walkthrough proves the chain across steps: corporate preset → guests
  sliders 55/65 → build step prices beer ≈ 120 ((50×65%×1.05)/100 = 20 ×
  rate 5); back to guests, slide to 100%/6h/80% men + trade → build prices
  ≈ 288 ((51×60%×1.3)/100 = 40 × rate 7); review carries ≈ 288, the 80/20
  gender line and the 100% preference line. Zero network sends before the
  explicit submit.
- Also fixed a real inconsistency the new walkthrough caught: the build
  step's math copy still computed with default preference/gender — its
  fineLines call now passes (and depends on) state.alcoholPct/state.menPct
  like the sidebar.
- Also fixed a stale-assert duplication in the walkthrough (double
  Add-all/review sequence) from the earlier restructure.

103/103 green, tsc clean, lint 0 errors; still uncommitted.

## Assigned quantities on the categories step — 29 November 2026 (latest)

User asked that the categories cards carry quantities assigned from the
choices made in sections 1–2 (event type, guests, age split, gender,
preference). `CategoriesStep.categoryPreview` now uses `fineLines` over the
STANDING selection instead of the group total: each card shows its own
assigned share (e.g. corporate at 60 guests/10 children/65% drinkers/55%
men: Beer & lager ≈ 120, Red wine ≈ 5, White wine ≈ 5, Champagne ≈ 3 /
Sparkling wine ≈ 3, non-alcoholic set ≈ 34–35 each). Uncovered categories
(champagne on house-parties) show "Ask our team" rather than an invented
number; zero-share members (tiny spirit plans across many picks) show no
number yet and are sized at the build step. Walkthrough asserts the beer
card's ≈ 120 and the red-wine 5-bottle split. 103/103 green, tsc clean,
lint 0 errors; still uncommitted.

## Categories start unselected (drinks.ng flow) — 29 November 2026 (latest)

User's drinks.ng screenshot showed the flow to function like: categories
start UNSELECTED, each card shows its own recommended quantity, and the
estimate populates as cards are picked. Changes:

- `initialWizardState.categories` is now EMPTY (the standing full-catalog
  selection is gone); the stage gate still requires ≥1 before leaving, and
  "Let our team decide" restores the full set in one tap.
- `hasWizardProgress` counts any picked category (empty = no progress, so
  fresh visits don't show a false "restored plan" chip).
- `CategoriesStep.categoryPreview`: a selected card shows its assigned share
  of the plan (fineLines over the standing selection); an unselected card
  shows the full group quantity it would receive alone — matching drinks.ng's
  per-card "Recommended N bottles".
- The sidebar's empty state reads "No drinks selected yet — pick your
  categories to see the recommended quantities."
- `wizardNotes` "Selected categories:" line only fires for a non-empty,
  non-full selection; the brief preferences key is omitted until drinks are
  picked.
- Walkthrough reworked for the flow: cards start unselected with per-card
  quantities, selecting Beer & lager populates the estimate (≈ 120), the
  build step plans only the selected drink, and the review carries "Beer &
  lager". 100/100 green, tsc clean, lint 0 errors; still uncommitted.

Note: the /events requirements stage still starts fully selected (its own
surface); the same start-empty flow can be applied there on request.

## /events requirements start unselected — 29 November 2026 (latest)

User asked to implement the same drinks.ng flow on the /events planner.
`initialEventState.categories` is now EMPTY: the requirements stage starts
unselected with per-card copy ("the priced plan populates as you pick"), the
stage gate still requires ≥1 before continuing, the occasion presets still
shape the guest profile independently, and the "Your plan" sidebar's empty
state reads "No drinks selected yet — pick your categories to see the live
bottles and prices." `hasEventProgress` counts any picked category (empty =
no progress). 103/103 green, tsc clean, lint 0 errors; still uncommitted.

## Quantity formula recalibration — 29 November 2026 (latest)

User challenged the formulas ("make research on the quantities"). Research
anchors: the industry rule (2 drinks per person in the first hour, 1 per
additional hour — ~5 alcoholic drinks per drinker over a 4-hour event),
standard pours (wine 150ml → 5 glasses/bottle, champagne 5–6, spirits 25ml
measures → 30/bottle per drinks.ng's own chat norms, water/soft in 75cl
bottles ≈ 1 serving each), and drinks.ng's production calibration (their
live 250/300-guest views: beer ≈ 0.32 bottles/guest, wine ≈ 0.32,
sparkling ≈ 0.08, champagne ≈ 0.12, spirits ≈ 0.15, water ≈ 1.7,
soft/mixers ≈ 0.2–0.5 — total ≈ 2.7 drinks/guest including non-alcoholic).

Our old formula over-counted massively (60 guests/4h → beer 120 bottles =
2 per guest just for beer; water (2+3)÷6 = 0.83 bottles/guest vs their 1.7+).
Recalibrated all three occasion configs to the researched targets:

- weddings: wine 70%×(1.5+0.5/h)÷5 = 0.42 bottles/guest; beer 40%×(1+0.1/h) =
  0.52; spirits 30%×(4+2/h)÷20 = 0.15 (≈ drinks.ng 0.147); water
  100%×(1.5+0.15/h)÷1 = 1.95 (≈ their 1.7–2.0 in 75cl bottles); soft
  85%×(0.5+0.25/h)÷2 = 0.53; toast 1 glass each = 0.2 unchanged.
- corporate: beer 60%×(0.5+0.15/h) = 0.57; wine 40%×(1+1/h)÷5 = 0.32 ✓
  exact; spirits 30%×(4+2/h)÷20 = 0.15 ✓; water-soft
  100%×(1.5+0.15/h)÷1 = 1.95 ✓; sparkling 50%×1÷6 = 0.083 ✓.
- house-parties: beers 70%×(1+0.25/h) = 1.2; spirits 40%×(4+2.5/h)÷23 =
  0.2; wine 30%×(2+1/h)÷5 = 0.3 ✓; mixers 100%×(2+1/h)÷3 = 1.67 ✓.

All quantity assertions across the battery were recomputed from the
calibrated configs (verified via a debug script, not hand arithmetic):
wizardQuantities parity/preference/gender/fineLines suites, the occasions
walkthrough (beer chain 24 → 48 → 72 across preference/hours/trade/men),
weddings-plan (12/30/48/9/120/36 and 6/12/24/3/48/12 with the renamed
'Bottled water (75cl)' list entry), corporate (6/48/20/9/120 and the 2-hour
recompute 12/48/16/9/168), house-parties (96/12/13/120). 103/103 green,
tsc clean, lint 0 errors; still uncommitted.

## Extended occasions calculate — 29 November 2026 (latest)

User asked that the other events in the first-section dropdown also get
quantity calculations. Implemented:

- **Family base config** (`components/Occasions/family/config.ts`):
  familyCelebrationCalc — modest beer (15% share), light wine (25%), a
  little spirits (8%), generous water & soft drinks (100%, 2.5+0.25/h in
  75cl bottles). Serves baby showers, naming ceremonies, religious events
  and funerals.
- **Occasion aliasing** (`occasionBase`/`categoryMappingFor` in
  lib/occasions/categoryRows.ts): every extended occasion normalizes to a
  base — traditional-wedding/engagement/anniversary/other → weddings;
  birthday/graduation/festival → house-parties; baby-shower/naming/
  religious/funeral → family; product-launch/conference → corporate —
  and CATEGORY_TO_ROWS gained a 'family' entry.
- **Registry**: WIZARD_CALCS keyed by base (weddings/corporate/house-parties/
  family); `wizardConfigFor(occasion)` resolves any id through occasionBase.
  Gifting and bulk remain null (per-recipient / own-bottles, honestly
  surfaced). The /events planner now uses the shared registry (its local
  EVENT_CONFIGS removed).
- The BuildListStep honest note remains only for gifting/bulk; every other
  occasion now sizes and prices across all 19 drinks.
- Tests: registry asserts every extended id resolves to the right base
  heading; fineLines end-to-end for birthday (house-party rows) and
  baby-shower (family rows, water ≫ beer); the duplicate test copies that
  had crept into wizardQuantities.test.cjs were consolidated. 103/103
  green, tsc clean, lint 0 errors; still uncommitted.

## Weighted non-alcoholic (and spirit/wine) splits — 29 November 2026 (latest)

User flagged that all non-alcoholic drinks carried identical quantities —
they shared one group row and the even split flattened them. Research
anchor: drinks.ng's per-guest coefficients differentiate every
non-alcoholic drink (water 2.0, juice 0.25, malt 0.2, energy 0.1, mixers
0.17 per guest). Fix:

- `FINE_CATEGORIES` gained a `planWeight` per drink
  (`PLAN_WEIGHTS`/`finePlanWeight` in lib/occasionCategories.ts):
  non-alcoholic weights water 2.0 ≫ soft 0.6 > juice/malt 0.3 > mixers
  0.2 > energy 0.15 > syrups 0.05; alcoholic weights differentiate within
  groups (champagne 1.3 vs sparkling 0.7, red 1.2 vs white 0.8, gin/whisky
  1.2 vs tequila/rum 0.5, liqueurs 0.3, cocktails 0.7).
- `fineLines` now distributes each group's plan **by weight** (largest
  remainder on the weighted allocation, 1-bottle floor when the group plan
  covers the members, sum always equals the group total). The math copy
  reads "weighted share" instead of "even share".
- Verified: weddings 60 guests/4h full catalog → Water 84, Soft 26,
  Juice 14, Malt 13, Mixers 9, Energy 7, Syrups 3 (was all 36); Red wine
  18 / White 12; Champagne 8 / Sparkling 4; Gin 2 / Tequila 1 / Liqueurs 1.
  Beer unchanged (alone in its group). Sum preserved.
- The /events planner's `requirementFor` keeps its even sibling split for
  now (its categories map to separate shop offers, so the split happens at
  the offer level); can be weighted the same way on request.

Tests updated to the weighted numbers (winePair 18/12, winePair60 11/7,
three spirits 4/3/2, six spirits 4/4/2/4/2/2, water ≫ juice assert).
103/103 green, tsc clean, lint 0 errors; still uncommitted.
