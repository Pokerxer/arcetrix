# Occasion preparation and staff review

Current flow (2026-10-21): category preferences + image catalogue autocomplete +
quantity list + event/contact/upload form. No customer occasion AI/chat. Preserve
catalogue search/bottle images, category controls and commercial guides. The shared
OccasionChatPlanner name remains for imports but renders a staff request form.
Floating shopping AI is hidden on /occasions and /my-account/chat routes; shopping
chat elsewhere remains available. Public mode=occasion chatbot calls return410.

Customer must sign in before submission. Their UUID-idempotent request is owned
by server JWT, not email matching. Receipt links to /my-account/chat/[id], and
profile Chat menu lists saved conversations. Customer may leave; team aims to reply
in about30minutes, may take longer when busy. No countdown or guaranteed response.
Reply method email or staff-sent WhatsApp, with explicit contact consent. Selected
bottles send numeric quantities only; no client prices or size/pack controls.
One supported list/photo uploaded only on Send. Failed send preserves fields/file
and UUID; a changed snapshot gets another UUID. No model on edits or submission.

Staff /occasion-requests queue checks original request, privately uses catalogue
AI if needed, edits/approves final reply and sends it. Approved replies are also
stored in the customer's profile chat. AI drafts never appear to customers. Email
requires real provider acceptance; WhatsApp human send is explicitly recorded.
Original files are private authenticated downloads. No stock reservation/orders.

Legacy inline AI components/helpers remain isolated for compatibility/tests but
are no longer mounted in occasion customer pages. Existing general shopping chat
has separate behavior. Latest handoff: docs/superpowers/specs/RESUME-occasion-staff-review.md.

Form accessibility (2026-10-27): failed validation focuses the first invalid field
and associates its visible error through aria-invalid/aria-describedby. Keep
validation client-side before requests, preserving details and idempotent retries.

Occasion planning tools and subpages (2026-10-27): the four occasion pages have
bespoke planning bodies without any AI. Corporate/house-parties/gifting mount
XxxPlanning via CommercialGuide body in app/occasions/[occasion]; weddings keeps
its own WeddingPage with SubpageNav, calculator and reserve-free shelf. Shared
primitives live in components/Occasions/planning (GuestDrinkCalculator,
OccasionShelf, SubpageNav) — deterministic quantities only, never client-side
price math; pricing stays on /shop and bottle pages. Subpage content is
registered per occasion in lib/occasions/<occasion>.ts and renders under
app/occasions/[occasion]/[subpage] (static params, 404 otherwise); the floating
shopping AI stays hidden because the /occasions/ prefix matcher covers subpages.

Gifting functions + animation pass (same day evening): /occasions/gifting has
four deterministic gifting tools mounted BEHIND GiftingToolkit (tabbed client
component: Build a hamper / Recipients / Budget guide / Message — one panel at
a time, `rise` crossfade, aria tablist/tab/tabpanel). HamperBuilder is onUse-
driven: the shared SuggestionQuantities summary lives in the toolkit, not the
builder (exactly one summary, persists across tabs). RecipientOrganizer totals
stay inside its tab. Logic modules: recipientPlan.ts, giftBudgetLadder.ts
(naira ladder 0/10000/25000/60000), giftMessages.ts (16 pairs × 3 templates).
Animations in giftAnimations.module.css (rise/dropIn/shimmer/dot) disabled
under prefers-reduced-motion. No AI, no models, no client-side price math.
macOS casing gotcha: the budget lib is giftBudgetLadder.ts so
`./GiftBudgetTiers` imports the component, not the lib — keep lib/component
names distinct. The CSS-module import requires the `.module.css` stub in the
gifting, weddings test loaders.

Gifting planning pass (earlier same day): page composition is hero → SubpageNav
→ story body → full-width tools band → request-form planner → footer.
OccasionShelf must never search with a human label: it resolves query || category || type || label and
has labelled skeletons plus a Try-again error state. CommercialGuide takes
optional `below` (full-width band before footer) and pages may carry
`facts?: string[]` quick-fact chips with anchored sections on subpages. Keep
Planning story/below splits when reworking those files: named exports
XxxPlanningBody/XxxPlanningBelow; the default export still composes both for
the component tests.

Category selection drives the quantity calculators:
lib/occasions/categoryRows.ts maps the planner checkboxes to CalcConfig row
ids per occasion; GuestDrinkCalculator gets a filtered config (nothing
selected = full config + tip line; checked categories with no row render an
honest uncovered note). Corporate/house-parties share the selection through
OccasionDrinksProvider + OccasionChatPlanner's optional context; weddings
passes its own state down. Extend CATEGORY_TO_ROWS and the occasion CalcConfig
together so every planner checkbox keeps a row (house-parties intentionally
has none for toast).
File ownership for parallel agents: Weddings/**, Occasions/corporate/**,
Occasions/house-parties/**, Occasions/gifting/** plus each lib/occasions entry.
Plan: docs/superpowers/plans/2026-10-27-occasion-pages-plan.md; spec:
docs/superpowers/specs/2026-10-27-occasion-pages-subpages-design.md.

SEO + design polish pass (DRI-23, 2026-11-06; plan doc
docs/superpowers/plans/2026-11-06-occasions-improvement-plan.md): sitemap.ts
lists all 13 occasions URLs; GuideStructuredData derives breadcrumbs from path
depth (and emits CollectionPage on the index when given collectionItems);
CommercialGuide shows the parent-occasion breadcrumb link on subpages;
SubpageNav accepts planHref (weddings passes #wedding-list — its planner never
mounts id="occasion-chat"); the shared SubpageInCopyLinks primitive in
Occasions/planning/ renders the in-copy subpage link sentence for the occasion
bodies (corporate sections.ts gained an optional links field; gifting keeps
inline links); OccasionsExplorer/OccasionCard link each occasion's subpages as
short chips on the index. Design alignment: gifting story sections are
unboxed to match the corporate/house-parties body rhythm; house-parties shelf
grid and summary card follow the shared SuggestionQuantities gold-border
treatment. occasions.test.cjs's loader also resolves <dir>/index.ts now
(weddings loader precedent) so lib/occasions can be imported by the explorer.
Keep these when reworking; the planner/chat files stay owned by the funnel
child (DRI-24), not by this note.

Post-send human chat modal (DRI-22, 2026-11-06; plan
docs/superpowers/plans/2026-11-06-occasions-improvement-plan.md): ownership of
`Occasions/chat/**` is the chat-modal child. When OccasionRequestForm
successfully submits it now reports the receipt through an optional
`onReceipt` callback; OccasionChatPlanner stores the receipt and mounts
`PostSendChat` (keyed by conversationId), which auto-opens the modal on send
and keeps a "Continue chat" affordance (with a client-side unread badge) once
closed in the same page session. All four occasion pages get it through the
planner. Files: `chat/PostSendChat.tsx` (controller + affordance),
`chat/PostSendChatModal.tsx` (dialog shell: role=dialog, aria-modal,
aria-labelledby title, focus trap, Escape closes, close hands focus to the
Continue-chat button, mobile full-screen sheet, static styling so
prefers-reduced-motion is respected by construction), `chat/`
`PostSendChatThread.tsx` (honest waiting copy — "about 30 minutes … longer
when busy" + a "Checked HH:MM" line so busy periods read as time passing,
never a fake automated message; staff/customer bubbles like
components/CustomerChat/ConversationPage), `chat/PostSendChatComposer.tsx`
(plain text only, 4,000 chars, no price/size/pack controls),
`chat/useOccasionThread.ts` (10s poll of the EXISTING
GET/POST /api/occasion-requests/:id/messages endpoints while the tab is
visible; unread counts are computed purely client-side per message `_id`
because the backend has no read state; failed sends keep their text and reuse
the send's UUID message key, mirroring the inline form's honest retry
language). The modal is a convenience pane over the same conversation;
`/my-account/chat/[id]` stays canonical and "Open full conversation" links
appear in the modal footer and the closed-state row. No AI is mounted: the
floating shopping AI stays hidden on /occasions and its subpages via the
CustomerChatbot prefix matcher, and the modal does not change the pathname so
it cannot re-appear while open. The public mode=occasion 410 contract, the
staff review flow and the receipt copy in OccasionRequestForm are untouched.
Tests: `components/Occasions/chat/postSendChat.test.cjs` (4 cases: dialog
a11y/copy/canonical link, closed-state unread badge via the poll, failed-send
retry-key behavior, planner mounts the modal from the form's receipt).

Post-send chat UX pass (DRI-27, 2026-11-06): `Occasions/chat/**` still owns the
pane; `/my-account/chat/[id]` stays canonical. Sends are optimistic:
`useOccasionThread.send(content[, existingLocalId])` queues a client-only
`local:<uuid>` bubble (`ChatMessage` shape + `local: 'sending'|'failed'` +
`error`), clears the composer, and re-uses the same UUID idempotency key on
retry; local ids NEVER enter the `_id` cursor math (`apply()`/seenId/unread
always compute from the pure server list) and extras survive polls until the
server document replaces them. Failed sends stay inline on the bubble (text +
server error + per-message Retry via `retryMessage`); the composer no longer
holds failed text or a banner error. Keyboards: `lib/chatKeyboard.ts`
`enterSubmitsMessage` — Enter sends on desktop, Shift+Enter newlines, and at
event time bails out for IME composition and coarse-pointer/virtual keyboards
(missing `matchMedia` API counts as desktop); button submit works everywhere.
Status surfaces all five request states + staff-reply precedence via
`lib/chatStatus.ts` `chatStatusCopy(status, replied, surface)` ('modal' band in
PostSendChatThread, 'closed' band in PostSendChat, 'page' header line in
ConversationPage) — delivery_failed copy states what failed (the staff plan
send), that the plan stays saved, and recovery by retry/email/WhatsApp per
consent; no countdowns. Day grouping via `lib/chatFormatting.ts`
`chatDayLabel`/`chatTimeLabel` (WAT, fixed UTC+1; Today/Yesterday/plain-date
headers; malformed timestamps degrade instead of throwing) and
`isAuthChatError` detects 401/auth-shaped errors, which render "Sign in to
continue" links built with `chatSignInHref` →
`/login?redirect=/my-account/chat/<id>&reason=expired` (established platform
convention), never dead-ending in error copy. Reply-arrival attention: while
the pane is closed, unread counts flash the document title `(n) prior title`
from the existing poll only (1.2 s interval in `PostSendChat`, exact prior
title restored when the pane opens/unmounts) plus ONE static closed-band
unread line. Tests: `chat/postSendChat.test.cjs` (11 cases) keeps the 6 prior
cases green — the failed-send case now asserts optimistic queue → inline
failure → same-UUID retry → success replacement — with additions for
five-status copy, keyboard bail-outs, WAT day grouping, title-flash restore
and the auth return path. jsdom gotchas: `window.matchMedia` does not exist
there (stub it for coarse-pointer tests) and React-controlled textarea values
leak into `document.body.textContent` — assert on the `[role=log]` node.

Integration pass (DRI-28, 2026-11-06): `chat/useOccasionThread.ts` now polls
incrementally on DRI-26's `after` cursor. The initial load stays the full
read; every later 10 s visible-tab tick reads
`GET /:id/messages?after=<last server _id>` (via
`customerConversation.read(id, { after })`), merges only strictly-newer
messages plus the brief `status`, and — when a full 30-message page returns —
re-pages immediately with the last id inside the same tick (bounded loop).
Cursor math lives in `lib/incrementalThread.ts` (`newestServerId`,
`incrementalSplit`, `FULL_PAGE`): optimistic `local:*` bubbles NEVER feed the
cursor, and any error or unclear response (ids at-or-before the cursor, brief
missing) degrades to a full read in the same tick. `lastCheckedAt` advances
on every successful read either way; unread stays session-derived for the
instant in-modal/continue-badge display while the reads themselves drain
`lastCustomerReadAt` server-side (authoritative unread for closed surfaces is
`customerUnreadCount` from `GET /mine` — see CustomerChat README). Tests:
`chat/postSendChat.test.cjs` (16 cases) adds after-cursor merge + status
update, 30-page immediate re-page, unclear-response and error fallbacks, and
the placeholder-exclusion case.

## Marketing, SEO and sales pass — 23 November 2026

All 13 occasion routes use `planning/OccasionBuyingSteps` for a clear
choose → brief → review handoff. The eight topic pages point to the parent’s
`#occasion-planner` (including weddings). `lib/occasionJourney.ts` owns occasion
form wording; gifting asks for recipient count in requirements and omits the
`guests` payload, including restored legacy drafts. No recipient schema or guest
planning arithmetic is repurposed. Bulk sign-in returns to `/bulk-drinks`.

Corporate now mounts `corporate/CorporateShopping`: approved public catalogue
examples from the shared `loadOccasionOffers` loader, exact seller/size links and
prices; categories remain usable when the API has no offers. Preserve existing
eligibility, stock and alcohol-free filtering. No new purchasing API.

`lib/occasionMetadata.ts` shares approved parent imagery with topic pages while
keeping their own titles, descriptions and canonicals. All eight snippets are
unique and at most 160 characters. CollectionPage uses a mainEntity ItemList.
Client gift procurement and multi-recipient gifting link to one another.

Accepted `submitOccasionRequest` receipts emit `generate_lead` through the
consent-aware analytics helper with only `lead_type: occasion` and allowlisted
`occasion_type`. Failed or incomplete receipts emit nothing. Analytics failure
cannot fail an accepted request. No contact, free text, budget or reference ID is
sent. WhatsApp clicks remain intent events.

Brief and search/index baseline: `docs/marketing/occasion-conversion-2026-11-23.md`.
Resume and verification: `docs/superpowers/specs/RESUME-occasion-marketing-sales.md`.

## Category quantities — 29 November 2026

The user's category-calculator request supersedes the older ban on client-side
planning estimates: the wizard now has a **read-only**, sample-offer budget plan,
using exact NGN seller prices/sizes and explicit gaps. It never sets checkout prices
or submits client prices. Generic quantities allocate servings before unit rounding;
gender does not change consumption, and children get water only pending age-specific
staff review. Maintain red/white styling and staff confirmation. Configuration,
source rationale and edge cases: `docs/memory/occasion-category-quantities.md`.

Automatic plan correction: `lib/wizardLivePlan.ts` is the source for automatic
request items and sidebar quantities. Category changes insert/remove complete rows
immediately; no copy step. Keep manual lists explicit and never display generic
reference totals alongside them. See occasion-category-quantities memory for
saved-plan migration and quantity-override rules.

Corrected quantity model (29 Nov, latest): ONE shared alcohol pool = adult
drinkers × duration curve (2 drinks first hour + 1/hour after, half-rate after
hour 6, × pace) — `alcoholServingsPerDrinker` in `lib/occasionQuantityPlan.ts`.
Whisky has no separate cap; selected alone it covers the full estimated demand,
and adding vodka/wine/beer redistributes the same pool (bar weights wine 50 /
beer 30 / spirits 20 / RTD cans 10; consumption weights inside each group).
RTD cocktails are 250ml single-serve cans. Toast is an explicit choice, one
shared 90ml pour deducted from the pool. The adult drinker % applies to adults
only; gender never changes quantities. Budget gaps stay explicit. Details and
worked examples: `docs/memory/occasion-category-quantities.md`.

Types-first flow (29 Nov, latest): the planner is seven steps — a "Drink types"
step (Wine, Beer & cider, Spirits, Champagne & Sparkling, Non-alcoholic) precedes
categories; a chosen type preselects its usual drinks and scopes the categories
grid. The fine-category catalog covers 28 drink families including brandy &
cognac, cider, rosé, fortified wine, palm wine & traditional drinks, yogurt
drinks, bitters and sake & soju. Engine unchanged except per-key serving sizes.
Details: docs/superpowers/specs/2026-11-29-occasion-types-design.md.

Planner calculation audit (2026-11-30 evening): brand picks live in
`lib/wizardProductPicks.ts` (always snapshot every shown brand; allocation
spreads VOLUME across real bottle sizes), picker UI in
`wizard/steps/BrandPicker.tsx` (photos, search, tap-to-add, reset), offer
mapping/pack matching in `wizard/useCatalogueOffers.ts`. Beer = one 330ml bottle
per drink; children get kid-safe refreshments. Details + verification:
docs/superpowers/specs/2026-11-29-occasion-types-design.md § "Calculation audit".

## Running estimate + budget tools — 30 November 2026

- `wizard/OccasionWizard.tsx` owns ONE catalogue sample from the types step on
  and hands every step a `WizardCatalogue` (`wizard/wizardSteps.ts`). The
  running `≈ ₦X total · ₦Y per guest` (`wizard/RunningEstimate.tsx`) shows on
  types, categories, build, review, the sidebar and the mobile bar. Display
  only — requests carry names, sizes and quantities, never prices.
- Sample-fetch failures are classified, not guessed (1 Dec 2026): each
  category attempt runs under `timedSignal` (`lib/abortSignal.ts`), so the
  worker knows whether the 12s timer fired. A timeout logs a one-line
  `console.warn` (Safari reports it as a bare "Fetch is aborted" AbortError —
  never stack-trace it; it auto-retries once, then the honest "Retry" status
  takes over). A parent-signal abort (unmount) stays silent; anything else is
  a genuine failure and keeps its `console.error`.
- Budget logic is pure and tested: `lib/occasionBudgetFit.ts`
  (`budgetFit`, `tierPlan`, `guestsCovered`, `fillVolume`) and
  `lib/occasionSavings.ts` ("Ways to save": `savingIdeas`, `applySavings`,
  `allSavings`, `listCost`). State bridges live in `lib/wizardProductPicks.ts`
  (`plannedCategories`, `linesPatch`, `rowsPatch`). UI:
  `wizard/steps/BudgetTools.tsx` + `wizard/steps/SavingsCard.tsx`.
- Ways to save rule: an idea never pours less (cheaper brand, better-value
  size of the same product, fold onto a cheaper brand already on the list, or a
  case round-up that costs no more); no bottle is touched twice in one round so
  listed savings add up; "Apply all" repeats rounds to a fixed point and "Save
  up to" is that exact total; the last apply can be undone.
- Brand quantities are typeable (`wizard/steps/QuantityInput.tsx`, used by
  `BrandPicker` between − / +): numeric keypad, commits on Enter/blur (not per
  keystroke), clamps to 0…stock, Escape reverts.
- Hand-set quantities stick: `quantityPatch` marks the pick `edited: true`
  (`ProductPick`, picker state only — never in a request). `togglePatch` keeps
  edited rows and spreads only the remaining volume over the others (+ the new
  brand); if every row is hand-set, a new brand starts at 1 bottle. Reset
  clears the flags; budget fit / tiers (`linesPatch`) write fresh picks.
- Chosen brand rows: `wizard/steps/ChosenBrandRow.tsx` (used by `BrandPicker`) —
  large bottle image (80–96px wide, object-contain on white), 3-line name, size ·
  ₦ each, pack-rate / case chips, × to remove (never the last brand), then a
  full-width row: stepper (typeable) + bold subtotal with the normal price struck
  through when a pack price or case applies. Built for the ~255px desktop panel.
- **Size switch (1 Dec):** when a product has more than one party-size bottle,
  the row shows Size pills ("70cl · ₦105,700", "1.5L · ₦238,100").
  `planningOffersFromProducts` keeps every single-bottle size (cheapest listing
  per volume, each with its own case) in `offer.sizes`, smallest first; the
  default is still 75cl → 1L → cheapest. A pill calls `sizePatch`
  (`lib/wizardProductPicks.ts`): the new size takes the row's place, covers the
  same volume rounded up (1 × 70cl → 1 Magnum → back = 3 × 70cl) and counts as
  hand-set; BrandPicker remembers the new offer (`onKnown`) so it stays priced,
  and hides a chosen product's other sizes from "More brands". Alcoholic sizes
  under 50cl stay excluded (user rule), so most spirits show no pills — the
  live catalogue lists one size for Ciroc, Tito's and Poliakov.
- Size labels: the shared `resolveOfferVolume` reads only bare labels ("70cl"),
  so "150cl (Magnum)", "70cl (Standard)" and "1.75 Liter" had no volume and were
  dropped. The planner reads them with `bottleLabelMl` (useCatalogueOffers.ts):
  a word-only note in brackets is fine; one with a number, pack, case, crate or
  a lone x is not ("75cl (6 Pack)" is not a bottle). The shared util is unchanged.
- **Ready-to-drink cocktails (1 Dec):** the planner key `cocktails` was searched
  as `category=cocktails` (the shop slug is `ready-to-drink-cocktails`) AND was
  on the unquoted skip list, so it never showed a brand. Now `CATEGORY_SLUG`
  maps it, it is sampled and priced, and it is `SINGLE_SERVE`: its 27.5–44cl
  bottles/cans are exempt from the 50cl alcohol minimum (Smirnoff Ice 33cl/60cl,
  MG Spirit 27.5cl). Syrups and mixers are still unquoted.
- **Beer and cider are single-serve too (1 Dec):** under the 50cl rule 5 of the
  9 shop beers (Budweiser, Desperados, Trophy, Flying Fish, Life — can or 33cl
  only) never appeared and the rest lost their cans/33–45cl bottles. Now all 9
  show, with size pills (Guinness 33/44/45/60cl). The shop stocks no alcoholic
  cider (category `cider` is empty), so that row stays brandless.
- **Size names (1 Dec):** pills, the row's size line and "More brands" tiles use
  the listing's display name (`offer.sizeLabel` = `displayName || size`: "Can
  440ml", "Bottle 600ml", "150cl (Magnum)"), falling back to the volume. Every
  Size has a `displayName` in the DB; the search API already sends it as `size`
  (product.service.js `size: displayName || size`) and leaves `displayName` null.
- Pack prices: the storefront pack rate (`packUnitPrice` for EVERY bottle once a
  line reaches `packThreshold`, same rule as the cart) is only on
  `/api/products/slug/:slug`, never in search/card payloads. `wizard/usePackRates.ts`
  fetches it for the brands on the list only (4 at a time in list order, cached per slug) and
  `OccasionWizard` attaches it to `offers`/`known`. `productLineCost` takes the
  cheaper of case SKUs and the pack rate; budget fit and Ways to save round up
  to the threshold when that costs no more ("Pack price" card). Brand rows show
  "₦X each from N", "pack price … saves ₦Y" and an "Add N more" nudge within
  half a pack.
- Swap cards + animation (`wizard/steps/SwapIdeaCard.tsx`): one card per idea —
  kind badge, green saving chip, FROM bottle → TO bottle (`next/image`, category
  icon fallback), units × ml and ₦ each (`+N` for merge, "in cases" for case).
  Scroll-snap row on mobile, auto-fill grid (≥13.5rem cards) from `sm`. Swap
  plays FROM-out / TO-in / "Saved ₦X" flash / collapse (CSS transitions,
  `SWAP_MS` 650) then applies; Apply all staggers visible cards 120ms then
  applies `everything.entries` once; buttons disabled meanwhile. New cards fade
  in (`dh-swap-in`, fill `backwards` — `both` would pin opacity and block the
  collapse). `prefers-reduced-motion` → no animation, applied immediately.
- Swap card design (2026-12-01, v2): header = category + match note (dot +
  "Same style" / "Same brand" / "Different style") left, kind tag right;
  bottle tiles square (≤7.5rem) — FROM muted (60% opacity, part grayscale,
  struck-through price, grey name), TO on a green-tinted tile with bold green
  price; round arrow chip between. Footer strip (dashed top border, off-white)
  pairs "You save ₦X" (large, green) with a filled green Swap button whose
  aria-label names both bottles. Spans set their own font sizes — a site-wide
  rule inflates bare spans inside `<p>`.
- Swap priority (2026-12-01): every cheaper product in the planner category
  is still offered, but a swap in the same catalogue subcategory OR the same
  brand wins a row over a bigger unrelated saving and is listed first
  (`matchOf` + `tier` in `lib/occasionSavings.ts`; order: related savings →
  other savings → zero-cost case round-ups). `SavingIdea.match` drives the
  card note "· Same style" / "· Same brand" / "· Different style".
  `planningOffersFromProducts` carries `subCategory` / `brand` ids; a missing
  id never matches.
- Rule: budget-fit never exceeds the cap, never cuts silently (preview lists
  every reduced drink, applied only on tap) and prefers cheaper brands/cases and
  other brands' stock before cutting volume. Water is cut last.
- `readWizardState` must restore `productInputsKey`, or every brand pick
  dies on reload.
- Full write-up: spec § "Running price estimate + budget-fit picking".

## Drink mix — 30 November 2026

- The alcohol pool's split (wine / beer / spirits / cans) follows crowd pace
  and event length (`lib/occasionMix.ts` `groupMix`); an applied
  `state.mixShares` ("Balance mix to my budget", `lib/wizardMix.ts`) overrides
  it. Total drinks never change with the mix.
- Rules: balance is computed from the automatic mix, chosen on the real plan
  estimate, offered only when it saves money, and spirits never gain share.
- UI: `wizard/MixCard.tsx` (types, categories, build). Spec § "Crowd-, length-
  and budget-aware drink mix".

## Mobile layout — 1 December 2026

Rules for phones (verified at 375px; desktop/`lg` unchanged):
- **Root font is 14px on phones**, so rem sizes shrink 12.5%: `min-h-11` was
  38.5px. Tap targets use px — `min-h-[44px]`, `h-[44px] w-[44px]`.
- **A site-wide rule sets `div, span, p { font-size: 16px }`.** Any of those
  without its own text class ignores its parent's size and renders 16px. Give
  every span/p/div that holds text an explicit `text-*` class.
- Inputs, textareas, selects and the occasion picker use `text-[16px] sm:text-sm`
  so iOS does not zoom on focus. `text-base` is **not** 16px here — it is 1rem,
  so 14px on phones. Fields are `min-h-[44px]` (EventStep, ExtrasStep).
- Sideways scroll rows on phones (`-mx-N … px-N overflow-x-auto snap-x`,
  grid/wrap again from `sm`): step rail (`OccasionWizard` — the current step
  scrolls into view), category tabs (`BuildListStep`), More brands
  (`BrandPicker`), package tiers (`BudgetTools`), swap cards (`SavingsCard`).
- Shell padding `px-4` on phones, `sm:px-6`; intro paragraph only on step 1
  on phones; Continue fills the row next to Back.
- Brand rows: stepper and subtotal side by side (struck price stacks above the
  subtotal; "Saves ₦X" below `xl`, "Pack price · you save ₦X" from `xl`).
- Estimate card: 2-column stats on phones, 3 from `sm`, 1 in the `lg` sidebar.
  Sticky mobile bar shows units and ≈ ₦ on two lines.
- Phone text floor (`styles/globals.scss`, end): below `sm`, inside
  `#occasion-planner`, `text-xs`/`text-[11px]` render 12.5px, `text-[9|10px]`
  11px, `text-sm` 14px (line-height raised where no `leading-*`). Desktop is
  unchanged. New small text in the planner needs no extra work — the floor
  applies to these classes automatically.

## Planning assumptions panel removed — 1 December 2026

User request: the collapsible "Planning assumptions & budget" panel
(`wizard/CategoryPlanningDetails.tsx`, below the build step) is gone, with its
two tests. It held the exact beverage-budget input, stock buffer %, energy-drink
%, champagne toast/bar choice, category weights and the "funded quantities"
quote. Saved state fields (`budgetAmount`, `bufferPct`, `sparklingService`, …)
are still read by the engine; only the controls are gone. The budget range
select on the Event step remains. 181 tests.

## "I already have a list" (paste mode) — 1 December 2026

User decision: the build step's second option ("I already know my bottles")
became **"I already have a list"** — "Paste it from WhatsApp or a note — we'll
match each bottle to the shop." Party lists in Nigeria usually arrive as a
WhatsApp message, so pasting beats typing bottles one by one. The first card
("Suggest quantities for me", RECOMMENDED) is unchanged. Still `buildMode: 'own'`.

- **Parser + matching rules (pure, tested):** `lib/occasionListParse.ts`,
  tests `lib/occasionListParse.test.cjs`. Reads "Hennessy VS x 6",
  "2 cartons Heineken", "Moet 12 bottles", "Coke 50", "water 10 packs",
  "Heineken 24x33cl 2 cartons", bullets/numbering/emoji/WhatsApp `*bold*`,
  word numbers ("a dozen"), age statements kept in the name ("12 years").
  Headers/greetings ("Drinks for Saturday:", "Hi guys", "Thanks 🙏") are
  skipped. Max **20 lines** — the draft, wizard restore and the server's list
  service all cap a request at 20; the review says how many were left out.
- **Search:** `wizard/usePastedListMatches.ts` — `catalogueSearchUrl(origin, '')`
  (empty key = whole catalogue), worker pool of **4**, `signalWithTimeout`,
  5-min cache. Per line it widens: full name (shorthand expanded: coke →
  coca-cola, jd, jw, water → table water) → longest word → its first 4 letters
  (catches "Hennesy"). Candidates are ranked locally (`rankCandidates`): share of
  the line's words in the name (one typo forgiven); ties → the standard bottle
  over a special release (a name word the line didn't ask for in `EDITION`:
  limited, edition, collector(s), anniversary, commemorative, version, release)
  → fewest extra words ("Hennessy Very Special (V.S.)" over "VS Gold Limited
  Edition") → search order. The catalogue has no plain "Hennessy XO", so
  "Hennesy XO" used to pick "XO Kim Jones Version" (fewest extras); it now picks
  "XO Cognac with Gift Pack". Asking for the edition ("Blue Label anniversary")
  still finds it; a higher match score always wins. Below 0.6 = Not found.
- **Not found → "Closest in the shop":** a line the shop lacks keeps the
  results its searches returned and offers them as tap-to-use tiles under the
  row (`closestCandidates`: same brand as the line's first word first —
  "martell vsop" → Martell Blue Swift / VS / XO / Chanteloup XXO — else any
  bottle sharing a word; editions last; max 4). The catalogue has no Martell
  VSOP, so before this the row showed nothing and the customer had to search.
- **Shop search in the row** runs as you type (350ms debounce, 2+ letters) and
  straight away when "Search the shop for this" opens; a matched row's
  "Change bottle or size" waits for typing (its other matches are already
  shown). A typed search widens like the matcher (full text → longest word →
  4-letter prefix) until something comes back. Search button/Enter still work. Sizes without a measurable volume ("unit-single" fudge) are dropped.
- **Size:** stated size (±5ml) → a can for "cans" → nearest size to a stated
  one the shop lacks (50cl → 60cl) → 75cl/70cl/1L → first.
- **Cartons/cases/crates/packs** become bottles/cans only when the pack size is
  known (the line's "24x33cl" or the product's case listing); otherwise the row
  stays `unit: 'cases'` with "cartons, pack size to confirm" in its size.
- **Review** (`wizard/steps/PasteListPanel.tsx`) uses the suggestions-mode
  brand-card design (ChosenBrandRow/BrandPicker): one bordered card, large
  bottle frame, name, size · ₦ each, chips (Not found, "2 cartons = 48 cans",
  Pack size to confirm, size not listed, No number given), × remove (Undo),
  −/+ stepper with typeable quantity, Subtotal, a grey footer with the ≈ ₦ list
  total, and "Change bottle or size" (size pills, "tap to use" tiles for other
  matches and shop search results, "keep as written"). Prices are display only. Not-found lines stay as
  "Not found — our team will source it" and are added as custom rows.
- **Confirm** writes `state.items` through `mergeListItems` (same product +
  size + unit merges; "Replace my list" when items already exist) with
  `onPatch({ items, buildMode: 'own' })` — names, sizes, quantities, product
  ids/slugs/images, **never prices or `sizes`**. Paste mode shows no
  "Build your bottle list" editor (removed 2026-12-01 at the user's request);
  the confirmed list shows in the sidebar ("Your list") and on Review.
  `BottleListPicker` is still used only for occasions without recommended
  quantities (e.g. gifting).
- **Pack sizes and pack prices** (2026-12-01): search cards carry no pack
  data, so `usePackInfo` fetches `/api/products/slug/:slug` for each chosen
  product (pool of 4, cached 5 min) and `packInfoFromProduct` reads
  `pricing.packThreshold` (= `Size.unitsPerPack`, the pack size) and
  `pricing.packUnitPrice`. `packSizeFor` order: the line's own "24x33cl" →
  that size's pack offer → a case listing. "2 packs of martell" → 2 × 6 =
  12 bottles; `unitPriceFor` charges the pack price once the bottles reach
  the pack size (same rule as the cart), so the subtotal is 12 × ₦49,100.
  Display only — requests still carry no prices. With no pack offer the row
  stays "Pack size to confirm" ("Checking pack size…" while loading).
  "2 carton on X" reads "on" as a typo for "of".
- **Row cards** (2026-12-01 redesign): each pasted line is its own card —
  the customer's line as a small chat bubble, then the bottle (frame, name,
  size · price, chips, "Change bottle or size"), then a footer with the
  stepper and subtotal. Phones: the list box runs edge to edge in the section
  and the subtotal is a full-width "Subtotal … ₦" row under the stepper; from
  `sm` the footer and the closest-match tiles indent to the text column
  (`sm:ml-[5.75rem]` = frame `w-20` + `gap-3`). Not-found cards are dashed cream.
- Matching: a line's age statement must agree with the product's
  ("glenfiddich 16" never matches Glenfiddich 18) — `matchScore` returns 0.
- **Add more from the shop** (under Match / Match again): a search-as-you-type
  shop search (`findInShop`, same widening as the row search). Tapping a
  result adds it as its own row (`RowOverride.manual`, bubble "Added from the
  shop", quantity 1); tapping a product already on the list adds 1 to that
  row. Manual rows survive "Match again"; the 20-line cap applies.
- Phones: quantity sits under the name (beside it from `sm`); the textarea,
  search input and quantity inputs are `text-[16px]` (see "Mobile layout").
- **20-line limit everywhere:** `MAX_BOTTLE_ITEMS = 20` in
  `lib/weddingBottleList.ts` (was 50) — the server rejects more than 20 items
  (`server/utils/occasionRequestInput.js`), so a 21+ list could never be sent.
  `WeddingBottleList` (wizard + /occasions/weddings) now says "One request
  holds up to 20 different products". Keep it in step with `MAX_LIST_LINES`.
- Verified live 1 Dec at /occasions (desktop + 375px) with an 11-line WhatsApp
  list: 9–10 matched, Gulder not in catalogue → Not found; reload keeps the
  list; review step shows it. 193 planner tests.
- Follow-ups done 1 Dec (later): 16px planner fields, 20-line limit, edition
  ties. Re-verified at 375px: event/extras/paste/quantity fields 16px and 44px
  tall, no sideways scroll; live "Hennesy XO" → "XO Cognac with Gift Pack".
  195 planner tests after the closest/search-as-you-type change. In that run "Moet" showed "Search failed" once (not
  investigated — may be a timeout under the 4-worker pool).

## Empty categories hidden — 1 December 2026

User request: the categories step does not show drinks the shop has no
product in yet. `wizard/useCategoryAvailability.ts` runs a one-product
in-stock search per category in the chosen types (same slugs as the price
sample, `CATEGORY_SLUG`; pool of 4, 10s timeout, 5-min cache). Only a
successful empty answer hides a card — while checking, or on a timeout or API
error, the card stays. A hidden category that was already picked (type
defaults, a saved plan) is removed from `state.categories`, and "Let our team
decide" skips hidden ones. If every drink in the chosen types is empty, the
step says so. Live 1 Dec: cider, sake & soju, yogurt, malt, palm wine,
coffee & tea, energy drinks and mixers have no in-stock product. The "has a
product" test is the raw search (any in-stock product), not the planner's
brand filters (50cl minimum, alcohol/non-alcohol match). 204 planner tests.

## Six brands per category — 2 December 2026

User rule: each category's brand list starts with up to **6** brands (was 3) —
`DEFAULT_BRANDS` in `lib/wizardProductPicks.ts`. Budget fit and the
Good/Better/Best tiers use the same 6 (`BRANDS` in `lib/occasionBudgetFit.ts`),
so applying a budget never shrinks the list back. A small category lists only
brands that get at least one bottle (`chosenRows` drops 0-bottle rows): gin
with 4 bottles shows 3 brands (2/1/1). More pack-rate fetches follow (one per
listed brand, still 4 at a time). Test fixtures widened to 7 wine brands
(picker) and 12 wine / 8 gin (tiers). Live 2 Dec: red wine 102 bottles → 6
brands. 205 planner tests.

## Paste mode sidebar: what's left + budget — 2 December 2026

User request: when products go on "Your list", the sidebar shows, per planned
category, how many bottles are still left to reach the guest plan, and how
much of the budget is left. This **supersedes** the 29 Nov rule "never show
generic reference totals alongside a manual list".

- Pure logic: `lib/occasionListCoverage.ts` (+ `.test.cjs`).
  `plannerKeyForCategory` maps the shop category (slug, else type) to a
  planner row — the shop splits whisky into scotch / bourbon / irish /
  japanese / rye / world, port into fortified, soda into soft drinks, etc.;
  gift sets, glassware and snacks map to nothing. `listCoverage` counts by
  VOLUME in the plan's assumed container (6 × 60cl beer covers 10 × 33cl) and
  rounds "left" up; `listBudget` = cap − priced cost; `listEntry` turns a
  row into an entry (size by label, pack price from the pack size, cartons
  "pack size to confirm" count but cover no volume and carry no price).
- Sources: rows still under review in `PasteListPanel` (reported through
  `onDraft` → `StepProps.onDraftList` → `OccasionWizard` `draftList`) PLUS the
  added `state.items`. Added items are priced/categorised from
  `/api/products/slug/:slug` (`useListCandidates` / `fetchListCandidate` in
  `usePastedListMatches.ts`, sharing one product-page cache with pack info,
  pool of 4). Search cards now carry `ListCandidate.category`.
- Sidebar (`EstimateSidebar.tsx` `ListProgress`, own mode only): "Guest plan ·
  left to add" rows (N on your list · plan ≈ M → "X left" / "Covered" /
  "+N extra"), "Also on your list" for lines with no planned category
  (not found, or a category not chosen), then "Your list so far ≈ ₦X", "Left
  in your budget" / "Over your budget" with a bar, and an unpriced-lines note.
  No budget set → asks for a range on the Event step. Automatic mode also
  gets one line "≈ ₦X left in your ₦Y budget". Budget = `budgetCap` (exact
  amount or the band's top). Prices stay display-only.
- Generic "(assumed)" rows (`fromSuggestions`, left over from automatic
  planning when switching to paste mode) are NOT counted — they are not
  products. They do still travel in the request — user decision (2 Dec):
  keep them when switching to paste mode.
- Live 2 Dec: Jack Daniel's 3 + Gordon's 4 + Gulder 6 for 100 guests →
  Gin 7 left, Whisky 8 left, Gulder under "Also on your list", ≈ ₦870,900 left
  of ₦2,000,000; same after "Use these 3 lines". 210 planner tests.

## Extras step redesign — 2 December 2026

`wizard/steps/ExtrasStep.tsx` (step 6) redesigned at the user's request; the
saved fields and the request are unchanged (`extras` toggles,
`preferredBrands`, `avoidBrands`, `notes` → `wizardNotes` "Add-ons to
discuss").
- Add-on cards (icon, name, one-line detail from `WIZARD_EXTRAS_DETAILS`,
  check box), 2 columns from `sm`, `aria-pressed`, ≥72px tall.
- Plan suggestions (`lib/wizardExtras.ts` `suggestedExtras`, tested): ice when
  any chilled drink is chosen (½ kg per guest), glassware for poured drinks
  (wine, bubbles, spirits), bartenders from 80 guests (one per 50 adults),
  gift packaging for gifting. Suggested cards lead with a "Suggested" tag and
  the reason; "Add suggested" turns them on (`withSuggestedExtras`, never
  turns anything off). Nothing is ticked automatically and nothing is priced.
- A status line names the chosen add-ons; brand fields sit in a "Brand
  preferences" group; brand/notes fields show live counters (120 / 500).
- Live 2 Dec at 375px: 200 guests, beer + red wine → "3 add-ons suit your
  plan", ice ≈ 100kg; no sideways scroll; notes 16px. 215 planner tests.
- 2 Dec (later), user request: removed **Event setup & canopies**, **Tables &
  chairs** and **DJ & entertainment** (not something we offer). Replaced with
  things we already have: **Decanters & carafes** (7 in stock), **Snacks &
  treats** (4) — both cards link to the shop category (`WIZARD_EXTRAS_SHOP`,
  also glassware, 10 in stock) — and **Delivery to your venue** (suggested
  when the city is Abuja: "Same-day delivery for eligible Abuja orders").
  Keys: `decanters`, `snacks`, `delivery`; `readWizardState` keeps known keys
  only, so old saved plans drop the removed ones. Shop categories checked
  empty 2 Dec: coolers-ice, gift hampers, packaging supplies, wine
  accessories. 217 planner tests.
- 2 Dec (later), user request: **Cocktails & mocktails** add-on at **₦5,000
  per guest** (all guests; hidden for gifting). `EXTRAS_PER_GUEST` +
  `extrasCost` in `lib/wizardExtras.ts`; the card shows "₦5,000 per guest · ≈
  ₦X for N guests"; the sidebar adds "+ Cocktails & mocktails (₦5,000 × N)"
  and subtracts it from "left in your budget" (automatic and paste modes).
  The drinks estimate itself is unchanged; the request carries only the
  toggle (label in "Add-ons to discuss"), never the price. 218 tests.
- 2 Dec (later), user request "calculate properly the cost for chilling and
  servers", with **typical Abuja rates as PLACEHOLDERS** (public data thin —
  replace with the team's prices in `SERVICE_RATES`, `lib/wizardExtras.ts`):
  ice ₦2,500 per 10kg bag (Leadership: a 20-sachet party bag ₦1,000–₦2,000,
  undated); bartender ₦25,000 and waiter ₦15,000 per event; >6 hours ×1.5.
  - Ice (`iceNeed`, from the guest plan's lines): ½ kg per litre of cold
    drinks (beer, bubbles, white/rosé, RTD, soft drinks, water, juice…),
    +10% per hour after 2 h (max +50%) for top-ups in the heat, plus 0.15 kg
    per spirit/cocktail drink served over ice; whole 10kg bags.
  - Servers (`staffNeed`): 1 bartender per 50 adults, 1 waiter per 25
    guests, at least one of each.
  - `extrasCost(state, lines)` now returns `{ key, detail, total }` lines for
    cocktails, ice and staff; cards show "≈ ₦X · detail" even when off; the
    sidebar adds each chosen one and subtracts it from the budget.
  - Live 2 Dec: 200 guests (20 children), 5 h, beer + red wine + gin → ice
    248kg = 25 bags ≈ ₦62,500; 4 bartenders + 8 waiters ≈ ₦220,000. 220 tests.
- 2 Dec (later), user: **one "Servers" role**, not bartenders + waiters.
  `staffNeed(guests, hours)`: 1 server per 20 guests (children included), at
  least one, `SERVICE_RATES.serverPerEvent` ₦15,000 (placeholder), >6 h ×1.5.
  200 guests → 10 servers ≈ ₦150,000. Label "Servers" in the brief. 220 tests.
- 2 Dec (later), user: **servers ₦20,000 each** and the customer can change
  the number — a −/+ row under the ticked Servers card (`state.servers`,
  1–500, unset = recommendation of 1 per 20 guests; Reset). The count travels
  in the brief as "Servers (N)" — never a price. **Cooling service** add-on
  (separate from Ice, now just "Ice"): chest coolers on site, 1 per 100
  litres of cold drinks, ₦10,000 per cooler per event (PLACEHOLDER,
  `SERVICE_RATES.coolerLitres` / `coolerPerEvent`; `coolingNeed`), suggested
  from 50 litres of cold drinks. 221 planner tests.
- 2 Dec (later), user prices: **Ice cubes** (renamed) in **5kg bags at
  ₦2,300** (real price, no longer a placeholder); **Cooling service from
  ₦50,000** = minimum charge (`coolingMinimum`); coolers above 5 (500L+) add
  the placeholder ₦10,000 each. 200 guests, beer+water 199L → 26 bags
  ₦59,800; cooling ₦50,000. 221 tests.
- 2 Dec (later), user: coolers are **6ft × 3ft** chest coolers — ₦10k was too
  small. Now **₦50,000 per cooler, one per 600 litres** of cold drinks
  (≈1.5m³ inside, room left for ice). Most events = 1 cooler = ₦50,000
  ("from ₦50k"); 700L → 2 coolers ₦100,000. 221 tests.
- 2 Dec (later), user: **cocktails & mocktails count is editable** — −/typeable/+
  under the ticked card (`state.cocktailGuests`, unset = every guest; "All
  guests" resets; `cocktailGuestsFor`). Brief: "Cocktails & mocktails (N guests)".
- **Glassware / decanters / snacks are picked on the same page**: ticking the
  card opens `wizard/steps/ExtraShopPicker.tsx` — the category's in-stock
  products (`catalogueSearchUrl(origin, slug)`, cached 5 min, Try again on
  failure), Add → −/qty/+; cheapest listing price shown (display only).
  Saved in `state.extraProducts[glassware|decanters|snacks]` (sanitised in
  `readWizardState`, max 12 each). Their total joins `extrasCost` ("N items")
  only while the card is ticked; the brief lists "Glassware: Name (size) × N"
  — names and quantities, never prices. "See all … in the shop" link kept.
  Live 2 Dec: Riedel glass added → "+ Glassware (1 item) ₦115,600". 223 tests.
- 2 Dec (later), user: **Brand preferences section removed** from the Extras
  step (both fields). `preferredBrands` / `avoidBrands` stay in state and the
  brief, so an older saved plan that had them still sends them; nothing new
  can be typed. 223 tests.

## Review step redesign — 2 December 2026

User request: "work on the design and functionality of the review section.
properly display all the products chosen and their quantities".
`wizard/steps/ReviewStep.tsx` (step 7) now shows the whole plan, nothing
summarised away; what is SENT is unchanged (same items, same `wizardNotes`).
- Pure logic: `lib/wizardReview.ts` (+ `wizardReview.test.cjs`, 7 tests).
  - `suggestionGroups` (automatic mode): one group per category with bottles.
    Picked brands = their own rows (photo, size, quantity, line ≈ ₦ with pack
    price) — the same rows the request carries (`auto-product-*`). A category
    without picks = one "<Category> — brand to choose" row (the generic
    `auto-<key>` row that is sent) with its quantity, plus the **suggested
    brands the estimate was priced with** (photo, size, × units — units are in
    that product's own size, so they need not add up to the assumed-size
    count). Labelled "our team confirms the final pick".
  - `ownListGroups` (paste/own mode): `state.items` grouped by the planner
    category of each product (`useListCandidates` → `plannerKeyForCategory`),
    in FINE_CATEGORIES order, with "Guest plan ≈ N" per group; leftover
    generic "(assumed)" rows keep their category; shop products outside the
    plan → "Also on your list" (also where a product sits while its page is
    still loading); lines with no shop product → "Our team will source".
    Cartons read as cartons ("Pack size to confirm"). Zero-quantity lines drop.
  - `reviewExtras`: every ticked add-on, Extras-step order, with its count —
    ice bags (kg), coolers, servers (notes "we suggest N" when the customer
    changed it), cocktail guests, and the glassware/decanters/snacks shop
    products (photo, size, × qty); ₦ from `extrasCost`; packaging/delivery
    and cards with no products picked = "To discuss · priced by our team".
- Layout: "Event" facts grid (occasion, date, where, guests, length, budget)
  + the guests stepper; "Drinks" card (unit totals by bottles/cans/cartons);
  "Extras & notes" (notes shown verbatim); a green "Estimated cost" card
  (drinks + each priced add-on + total + left/over the `budgetCap` with a
  bar; says how many lines are unpriced). Each card has an Edit button
  (44px) that jumps to its step. Automatic-mode drinks ₦ = the shell's
  `catalogue.estimate` (same as the sidebar); own mode = sum of priced rows.
- Gifting (no guest plan) in "suggestions" mode falls back to the own-list
  grouping so a hand-built list still shows.
- `EXTRA_ICONS` is now exported from `ExtrasStep.tsx` (shared with Review).
- Live 2 Dec at /occasions, desktop + 375px: automatic (200 guests, red wine
  / beer / gin / water, 5 add-ons) and own list (Heineken cans, Gordon's,
  Jameson, Gulder cartons not found, Riedel glasses × 2); no sideways scroll,
  Edit → Build works, request form still mounts. 230 planner tests.
- 3 Dec: the shared `Stepper` input (`GuestsStep.tsx`) has `min-w-[3.5ch]`
  and Review's stepper box is `w-56`, so "999" no longer clips (54px at
  375px; step 2's adults/children rows unchanged, no sideways scroll).
- 3 Dec: an un-picked category's Review row now shows the bottles Build
  totals (the suggested brands' own sizes — 1 × 75cl planned over two 70cl
  brands = 2 bottles), with "Planned 1 bottle of 75cl" underneath when the
  counts differ. The request still sends the planned generic row (1 × 750ml
  (assumed)), per the 2 Dec decision. Test in `wizardReview.test.cjs`.
- 3 Dec: "Add to cart and pay" now buys a brand-not-chosen row as its
  suggested brands (the Review `basis`, exact `seller:size` listings, each
  in its own units). User (3 Dec): "just add everything in the review to the
  cart" — every product goes in on its own (`settleCart` in
  `lib/occasionCartLines.ts`); only a brand that cannot (out of stock, size
  gone…) is listed for our team, tagged `rowId` so the agent request carries
  its Review row. "N of M lines" counts Review rows with something in the
  cart (`rowsInCart`).
- 3 Dec ("even the extras"): Extras-step shop products (`state.extraProducts`)
  join the cart check from `ReviewStep` as `listed` rows, id
  `extra-<key>-<productId>`, `item: true` (counted in items); no size label →
  `anySize` takes any sellable size.
- 3 Dec, user decision "Service products": ice, coolers, servers and
  cocktail service are bought as shop products — slugs in
  `lib/occasionServiceProducts.ts` (event-ice-bag, event-chest-cooler-hire,
  event-server, event-cocktail-service-per-guest), quantity =
  `ReviewExtra.units`. **Created LIVE 3 Dec 2026** (user: "create them") by
  `server/scripts/seed-occasion-service-products.js` (first on Wyn City; moved
  to the DrinksHarbour house seller 4 Dec — see below): approved +
  published, ₦2,300 / ₦50,000 / ₦20,000 / ₦5,000, 9,999 standing stock in
  the marketplace warehouse via `adjustStock` (storefront stock = warehouse
  ledger, not `Size.stock`). Re-run the script to re-pin prices. They are
  public shop products (visible in search/shop). Delivery stays with
  checkout; packaging with our team; long-event ×1.5 not applied to servers.
  An extras product left for our team travels in the brief's extras line,
  not as a request item. Not checked live. Rows with no suggested brands still
  say "Brand not chosen yet". Not re-checked live (session cost).
- Known/not changed: a seeded list whose size label
  does not match a shop size label shows "Price to confirm" (same rule as the
  sidebar's `listEntry`).
- User decision (2 Dec): a category with no picked brands keeps sending ONE generic "(assumed)" row; the suggested brands stay display-only on Review. Do not re-raise.

## Review step: cart or agent — 3 December 2026

User request: from the review step, let the customer add the list to the cart
and pay, or hand it to an agent who sources missing items and returns the
total. `wizard/steps/FinishChoice.tsx` replaces the old "send the request
below" ending with an explicit choice (two radio cards, 44px):
- **Add to cart and pay now.** `wizard/useOccasionCart.ts` checks each review
  row against its live product page (`fetchProductPage`, now exported from
  `usePastedListMatches.ts`) and adds the buyable ones with the storefront's
  own `useCart().addToCart` — the merchandising shape (product narrowed to the
  one listing + size). **Identity + quantity only**: the cart prices from the
  listing and checkout re-prices on the server; planner estimates never enter
  the cart. A line already in the cart (same listing + size) is raised to the
  planned quantity, never doubled (pressing Add twice is safe). No blocked
  lines → straight to `/cart`; otherwise "N lines are in your cart · Go to
  cart and pay" plus the request form carrying ONLY the leftover rows.
  Product reads start only when the customer picks this option.
- **Can't go in the cart** (listed with the reason, pure rules in
  `lib/occasionCartLines.ts`, 8 tests): not in the shop, brand not chosen
  (generic "(assumed)" rows), cartons with an unknown pack size, out of stock
  / unpriced / minimum order above 1, size no longer listed, **short stock**
  (whole row goes to the team — a row is never split), product unreadable.
- Suggestions mode: picked brands carry their exact listing — the review row
  id `auto-product-<seller>:<size>` is the offer id, and the slug comes from
  the offer's `href`; a restored pick with no href is found by a name search
  whose result contains that seller listing (`productForOffer`). Own list:
  matched by the row's size label (displayName or size, case/space-blind);
  several sellers → one that covers the whole quantity, most stock first.
- **Send the list to an agent.** The existing request form (sign-in), whole
  list, with "How it works" copy: a person sources what we don't stock, comes
  back with the final total, you pay only once you agree, nothing charged or
  reserved now.
- The cart may show a different total from the estimate: the planner prices
  cases from a separate case listing; the cart adds single bottles and
  applies the listing's own pack price.
- Live 3 Dec at /occasions (desktop + 375px, no sideways scroll): own list
  (Heineken cans ×24 + Gordon's ×6 → cart; Hennessy short, Gulder cartons,
  Palm wine → team) and suggestions (4 picked gins → cart with the exact
  listing ids; Beer/Water "brand not chosen" → team); /cart showed the lines;
  pressing Add again kept 24/6. Test cart emptied afterwards; no order placed.
  The no-href name-search fallback was not exercised live.
- `occasions.test.cjs` now mocks `next/navigation` + `CartContext` and picks
  "Send the list to an agent" before checking the form. 238 planner tests.
- Live 3 Dec (evening) — EVERYTHING on Review goes in the cart, verified at
  1280px, the 800px pane and 375px: un-picked Red wine / Beer / Gin / Water
  rows → each suggested brand its own cart line (15); picked beer brands →
  their own lines; Extras glassware + snacks (biscuit tin has size
  "unit-single" → `anySize`); the four live service products (ice bags,
  cooler, servers, cocktails per guest). 20 cart lines, 158 items, every
  quantity = the Review quantity; /cart subtotal ₦756,500 / ₦755,100. Only
  Flying Fish (1 in stock, plan wanted 8–9) landed under "Can't go in the
  cart" — genuine short stock. Fix: FinishChoice no longer prints internal
  `unit-*` size codes ("· unit-single") in its list. Test cart emptied,
  wizard key cleared.
- 3 Dec follow-up (user: "fix both"): `lib/visibleSizeLabel.ts` (+ test)
  hides internal `unit-*` size codes on /cart, the cart drawer
  (`Modal/ModalCart.tsx`), the checkout summary and FinishChoice; stored
  values unchanged (cart identity, orders, procurement copy keep them). The
  four service products got images LIVE: `server/scripts/
  occasion-service-images.js` draws brand-colour SVG art, renders 800×800 PNG
  with sharp, uploads to Cloudinary `drinksharbour/products/services` (tag
  `occasion-service`) and sets `Product.images` (dry run by default; skips a
  product that already has a usable image unless FORCE=1). Verified at 375px
  (/cart) and 1280px (drawer): images load, no "unit-single".
- 4 Dec, user decision "1" (approved "Approve + hide from /vendors"): the four
  service products are sold by **DrinksHarbour**, not Wyn City. LIVE:
  `server/scripts/create-platform-seller-tenant.js` made tenant
  `DrinksHarbour` (slug `drinksharbour` — a reserved subdomain, so no
  subdomain shop; id `6b11df5d8c55d9573a7a66ed`, warehouse DH-WH-001
  `6b11df5e8c55d9573a7a66ee`). It is `isPlatformSeller: true` (new Tenant
  field; `/api/stores` + `/api/stores/:slug` skip it, so it is not in /vendors
  or the sitemap) and deliberately NOT `isSystemTenant` (Wyn City holds that;
  super-admin listing creation picks it). Approved, plan enterprise,
  subscription `active`, no billing provider / Paystack codes / users / bank
  account → never billed or read-only, no tenant emails, payouts fail closed.
  Markup 0% + size override 0 → cost = price, customer prices unchanged.
  The seed script now defaults to that tenant, uses `DH-EVT-*` SKUs
  (SubProduct sku is globally unique live) and retires any other tenant's
  copy (archived, unpublished, warehouse stock adjusted to 0). Wyn City's four
  listings are retired that way. The house seller has no users, so the seed
  uses a super_admin as `adjustStock` actor (InventoryMovement needs
  `performedBy`; the first run's 4 mirror rows were backfilled). Verified:
  `/api/products/slug/<slug>` lists only DrinksHarbour at ₦2,300 / ₦50,000 /
  ₦20,000 / ₦5,000, 9,999 in stock; guest /cart showed all four "DrinksHarbour"
  lines, subtotal ₦77,300 (cart emptied, no checkout).
- 4 Dec follow-up (user: "fix the still open"): order alerts. Every order
  already emails `ADMIN_EMAIL` with a per-seller breakdown. The seller "new
  order" email + WhatsApp in `order.controller` were gated on `tenant.email` /
  `tenant.phone || tenant.whatsapp` — **not Tenant schema fields** (it has
  `contactEmail` / `contactPhone`), so NO seller was ever alerted. The gate
  and `whatsapp.service.sendNewOrderAlertWhatsApp` now read
  `contactEmail` / `contactPhone` too (affects every vendor with those set).
  The house seller's `contactEmail` = `ADMIN_EMAIL` (set LIVE by
  `create-platform-seller-tenant.js`; override with `PLATFORM_SELLER_EMAIL`).
  111 order/WhatsApp tests pass. Still needs a deploy (user's call) for prod
  to hide DrinksHarbour from /vendors and to send the seller alerts.

## Subpages use the planner math — 4 December 2026

User request: /occasions/weddings, /corporate, /house-parties and /gifting must
use the 7-step planner's calculation. They used their own share-per-row math
(`GuestDrinkCalculator` + the CalcConfig rows in `Weddings/planning.ts`,
`corporate/calcConfig.ts`, `house-parties/config.ts`): every row had its own
share × drinks-per-guest × extra-hour rate, no shared alcohol pool, no
children, no drinker %, no pace, no buffer, case rounding (6/12/24) and
75cl water. Example, house party 60 guests × 4h: old beer 96 / water 120,
planner beer 54 / water 132.

- **One bridge:** `lib/occasionSubpagePlan.ts`. `subpageWizardState` builds a
  real `WizardState` from occasion + guests + hours + pace + the page's five
  drink checkboxes; `subpagePlan` runs the planner's own `livePlanLines`
  (→ `categoryPlan`), `iceNeed`, `coolingNeed`, `staffNeed`. No copied math.
- **Presets = the wizard's:** `occasionGuestProfile` (children from
  `adultsPct`, `menPct`, `alcoholPct` from `OCCASION_PROFILES`) — the wizard's
  occasion effect now calls the same function. Checkbox → type: toast →
  Champagne & sparkling, wine, beer, spirits, alcohol-free → Non-alcoholic;
  each type adds its `defaults` (same as a tap on the types step). Nothing
  checked = all five types.
- **`planning/GuestDrinkCalculator.tsx`** (weddings, corporate, house parties)
  now takes `occasion`, `selection`, `heading`, `intro`; shows guests, hours,
  pace, the preset line ("54 adults + 6 children, about 60% …"), one row per
  planner category with its assumed container ("75cl bottles", "33cl
  bottles", "1L cartons"), ice bags / chest coolers / servers, "Add to list"
  (name + quantity only) and **"Open in the 7-step planner"**.
- **Handoff:** `plannerHref` → `/occasions?occasion=…&guests=…&hours=…[&pace=…]
  [&types=…][&budget=<band>]#occasion-planner`. `OccasionWizard` reads it with
  `wizardDeepLinkPatch`: with guests it applies the preset + types' defaults and
  clears saved typeScales / mixShares / weights / buffer / sparkling / brand
  picks so the numbers equal the subpage's. `?occasion=` alone behaves as
  before. Bad values are ignored. No prices, names or contacts travel.
- **Gifting** has no guest plan, exactly like the wizard (`wizardConfigFor`
  → null). The Recipients tab now offers "Open N recipients in the 7-step
  planner": guests = recipient count, children 0, and the planned total as the
  wizard's budget band (`budgetRangeFor`). Amounts never go in the URL.
- **Tests:** `lib/occasionSubpagePlan.test.cjs` (parity per page, deep links,
  bands) + one DOM parity test each in `Weddings/weddings-plan.test.cjs`,
  `corporate/corporate.test.cjs`, `house-parties/house-parties.test.cjs`,
  `gifting/gifting.test.cjs`. Planner suite 264/264; tsc clean; eslint 0 errors.
- **Live check (4 Dec):** each page's numbers equal the wizard's live plan after
  its link (e.g. weddings 60×4: champagne 3, sparkling 2, red 9, white 6,
  beer 43, gin/whisky/brandy 1, soft 95, water 132, juice 16 — both sides;
  house parties 25×6 lively via a real link click). No sideways scroll at 375px.

Kept on purpose (no planner equivalent): cocktail recipes
(`house-parties/cocktailPlan.ts`, pour-based ingredient bottles), gift ladder,
hamper builder, gift finder, messages, recipient budgets, corporate shelves
and sections. Not shown on subpages: the ≈ ₦ estimate and budget fit — they
need the planner's live catalogue sample and brand picks; the handoff opens
them with the same inputs. The CalcConfig rows remain only as the
`wizardConfigFor` gate and `popular` top categories. `family/config.ts` has no
page of its own.

### /events uses the planner math too — 4 December 2026

- **Bridge:** `lib/eventPlanRequirements.ts`. `eventWizardState` turns the
  /events state (`eventType` → occasion, guests, children, hours, pace,
  menPct, alcoholPct, `categories` — already fine ids) into a `WizardState`;
  `eventRequirements` = `livePlanLines` units per category. `EventPlanner`
  spreads those units across live offers with the unchanged
  `allocateRequirement`. The old `computeSuggestions` (share rows + even split
  across siblings) had no callers left and was removed from
  `lib/wizardQuantities.ts` with its tests.
- **Preset:** the event-type effect calls `occasionGuestProfile` (same code
  as the wizard's occasion effect, incl. "guests not entered yet → keep
  children").
- **Water — decision: show it, like the wizard.** `categoryPlan` always adds
  water; /events lists that line even when Water was not ticked, so totals
  equal /occasions. `eventOfferCategories` adds `water` to the live-offer
  fetch so it can be priced.
- **Tests:** `lib/eventPlanRequirements.test.cjs` — per-category parity with
  `livePlanLines` over 5 occasions/paces, parity with a subpage deep-link plan
  (weddings 60×4 → beer 43, water 132), forced water, empty cases, and
  "no `computeSuggestions`/`occasionProfileFor` in EventPlanner". Planner
  suite 275/275; tsc clean; eslint 0 errors.
- **Live check (4 Dec, :3002):** /events weddings 60 guests (6 children,
  same as the wizard preset) × 4h, the wizard's 11 default drinks → per
  category champagne 3, sparkling 2, red 9, white 6, beer 43, gin/whisky/
  brandy 1, soft 95, water 132, juice 16 (offer lines summed) — identical to
  `/occasions?occasion=weddings&guests=60&hours=4`. Juice-only showed water
  132 too. 375px: the stage grid now has `grid-cols-1` — its implicit `auto`
  column grew to 413px on Products/Review (long offer rows), clipped by the
  body's `overflow-x:hidden`. All 7 stages fit at 375px now.
- **Offer loading fixed (same day):** category taps used to refire every
  category search per tap; on the slow local API they piled into the 3.5s
  timeout and every line became a "sourcing request" until a reload. Now
  `EventPlanner`'s offer effect is keyed on `eventOffersKey(...)` (sorted
  search slugs only — event type, guest count and slug-sharing categories
  such as red/white wine no longer refetch), debounced 600ms
  (`OFFER_DEBOUNCE_MS`), and each superseded batch is aborted:
  `loadEventOffers(ids, signal)` combines the caller's signal with the
  per-search 3.5s timeout via `signalWithTimeout` (never `AbortSignal.any`).
  `loadedOffersRef` is set only when a load really starts and cleared when one
  is aborted, so a cleared timer never strands a key. Aborted results never
  reach state. Tests: `lib/eventOffers.test.cjs` (+4; planner suite 279). Live: 10 taps 300ms apart →
  one batch (6 searches, all 200), sidebar quantities equal
  `eventRequirements` (beer+soft+juice: 179/95/16, water 132). Note the local
  API itself is slow (a lone `wine` search took 10.7s), so a large batch can
  still time out a few categories into sourcing lines; that is the API, not
  the planner.

## One calculator on every occasion page — 4 December 2026

**Supersedes the two sections above** ("Subpages use the planner math" and
"/events uses the planner math too"): those pages no longer have calculators of
their own. User decision: every occasion page uses the /occasions 7-step
calculator; keep hero + calculator + guide text and strip everything else.

- **Routes:** `app/occasions/[occasion]/page.tsx` (weddings, corporate,
  house-parties, gifting) renders `OccasionLandingPage`: a plain hero
  (breadcrumb, `page.heading`, `page.intro`, "Plan your drinks" →
  `#occasion-planner`), then `<OccasionWizard occasion={slug} scope={slug} />`,
  then `page.sections` (guide text from `lib/commercialPages.ts`) and links to
  the nested guides (`getOccasionSubpages`). `app/events/page.tsx` keeps its
  hero and renders `<OccasionWizard scope="events" />` (no preset).
- **Removed from those pages:** WeddingPage/WeddingPlanner/WeddingShopping,
  the corporate/house-party/gifting tools and storefront heroes/shelves,
  OccasionChatPlanner, OccasionCtaBand, OccasionBuyingSteps, SubpageNav,
  the CommercialGuide brief aside + WhatsApp link, and `EventPlanner`.
  Nested guide pages (`[occasion]/[subpage]`) are unchanged.
- **Wizard props:** `occasion` presets a FRESH plan (also after "Start over");
  `scope` gives each page its own sessionStorage slot
  (`wizardStorageKey(scope)` → `drinksharbour-occasion-wizard:<scope>`), so a
  plan on one page never overwrites another or /occasions (bare key). The
  "restored your plan" banner ignores an occasion that only came from the
  preset.
- **Children follow the guest count (all pages, incl. /occasions):** the
  occasion is chosen before guests, so its children share used to be applied
  against 0 guests and stay 0. Now, while children still equal the occasion's
  share of the previous guest count (customer hasn't set them), they follow
  guests — weddings 60 → 6, also when typed digit by digit. Restored plans and
  deep links keep their own numbers (`skipGuestProfileRef`).
- **Old calculators DELETED (user-approved, same day):** 47 files no page
  imported any more — all of `components/Events/`, `lib/eventOffers.ts`,
  `lib/eventPlanRequirements.ts`, `lib/eventPlannerState.ts`, the
  corporate/house-party/gifting tools + storefronts, WeddingPage/Planner/
  Shopping/Hero/Help/ChatHelp/Quantities, GuestDrinkCalculator,
  OccasionCtaBand, occasionOffers. Tests that only exercised them were removed
  (event libs, occasionsDraft, wedding-chat, most of corporate/gifting/
  house-parties/occasion-request, parts of weddings-plan, inline-wedding-ai,
  occasionSubpagePlan's gifting test); `events.test.cjs` moved to `app/events/`.
  Archive of the 47 files + affected tests, kept outside the repo:
  `occasion-cleanup-backup.tgz` in the session scratchpad
  (may be cleared on reboot).
- **Kept although unused by any page (user chose "only the listed ones"):**
  OccasionChat/ChatComposer/ChatEntry/ChatPlanner, OccasionPlanner,
  OccasionShelf, SubpageInCopyLinks, plus what they import:
  OccasionDrinksContext and Weddings `useWeddingAiChat`, `WeddingAiTranscript`,
  `WeddingAiProductChoices`, `WeddingDrinkInterests`, `data.ts`.
- **SEO kept:** each page's CollectionPage ItemList now lists its nested guide
  links (the visible "More … guides" list); canonical, metadata and
  BreadcrumbList unchanged. `app/seo-growth.test.cjs` occasion tests rewritten
  for the new pages (they had been failing since the page change).
- **Tests:** `weddings.test.cjs` now asserts all four routes render one h1,
  one `#occasion-planner`, guide text, breadcrumb schema and no WhatsApp band
  or chat; `events.test.cjs` asserts /events renders the wizard, not
  EventPlanner. After the deletion: planner suite + seo-growth 263/263; tsc + eslint clean (warnings are in
  untouched files). Live: all five pages render one calculator, correct preset,
  no page overflow at 375px.

## Occasion pages: design + SEO pass — 4 December 2026

User asked for design, functionality and SEO on the four occasion pages and
/events ("Full: SEO + design").

- **Content lives in `lib/occasionLanding.ts`** (one place, tested in
  `lib/occasionLanding.test.cjs`): per-occasion theme (CSS variables
  `--occ-deep/accent/wash/ink`, never dynamic Tailwind), eyebrow, unique
  planner H2 (`OccasionWizard` `title` prop), worked example, Q&A, section
  headings. **Every number is computed with `subpagePlan`** (the planner's own
  math), e.g. weddings 100 guests × 5 h → 275 water, 198 soft drinks, 90 beer,
  33 juice, 18 red, 12 white, 5 champagne, 3 sparkling, 2 gin/whisky/brandy.
  No prices anywhere in this copy.
- **Layout (`OccasionLandingPage.tsx`):** hero in the occasion's colours with
  the **pour sheet** (bar-chit worked example; gifting shows a "Have these
  ready" gift card from `page.checklist` because gifting has no guest plan) →
  calculator → guide with sticky "On this page" nav (desktop), sections,
  "Common questions" (`<details>`, first open; the first answer is the computed
  "how many drinks for N guests"), "Shop … drinks" links (`page.shelves`,
  restores the /shop?category= internal links) and guide cards (subpage
  title + description). 375px: no overflow.
- **SEO:** descriptions rewritten to match the pages (plan → shop/send, ≤160,
  unique; gifting keeps "personal message"). Word count ~350 → ~600–685.
  No FAQPage schema on purpose: Google limits FAQ rich results to
  government/health sites, so the Q&A is for readers and relevance only.
  **/events** now targets the calculator intent ("how much drink"): new
  title/description/H1, WebPage + BreadcrumbList via `GuideStructuredData`, a
  "How the numbers are worked out" section (pace 0.75/1/1.25, 10% buffer,
  `Math.ceil` units, water always planned — all checked in
  `lib/occasionQuantityPlan.ts`/`wizardState.ts`) and links to the 4 occasion
  pages. The buffer is NOT user-editable — don't claim it is.
- **Tests:** planner + seo-growth + seo-audit filter 287/287; tsc + eslint
  clean. Route tests that render these pages must stub `@/app/fonts`
  (`next/font/local` is not a function under the plain Node loader).

## Gifting has its own math — 4 December 2026

User: "the gifting calculation should be different" → build it. Before this,
the planner had NO gifting math (only a recipient count; the customer built
the list by hand) and two notes pointed to a gifting toolkit deleted earlier
the same day.

- **`lib/giftingPlan.ts` (pure, tested in `lib/giftingPlan.test.cjs`):**
  recipient GROUPS `{label, recipients, budget per gift, format, alcoholFree}`.
  Formats: `single` = 1 bottle; `pair` = 1 bottle + 1 alcohol-free; `hamper` =
  2 bottles + 1 alcohol-free (all-alcoholic when no alcohol-free drink is
  chosen). Alcohol-free groups take only alcohol-free choices. Items share
  across the chosen categories by largest remainder; **no buffer** (gifts are
  counted); **water is never a gift**. `giftBudgetTotal` = Σ recipients ×
  budget → mirrored into `state.budgetAmount` so live-offer sampling and the
  budget tools work.
- **Wiring:** `WizardState.giftGroups?` (sanitised on restore);
  `livePlanLines` uses `giftingLines` for gifting (`plansQuantities(occasion)`
  = guest-plan config OR gifting); `planningInputKey` includes the groups;
  `liveWizardState` now runs for gifting; `BuildListStep` treats gifting like
  a sized occasion (recommended lines, brand picks, estimate). Guests step
  shows `GiftGroupsEditor` (up to 6 groups; `guests` mirrors the total;
  validation "Add at least one recipient to a group."). Dead toolkit notes
  replaced; build-step copy says "recipient groups" for gifting.
- **Gifting page:** the pour sheet is now a real worked example (3 clients ×
  hamper, 20 staff × bottle + alcohol-free, 5 alcohol-free → juice 28,
  champagne 9, red wine 9, whisky 8) and the first Q&A explains the format
  math. Live: build step showed red 13 / whisky 13 / juice 23 for 3 hampers +
  20 pairs, priced from live offers; editor fits 375px.
- **Not done:** gift packaging is still the Extras checkbox (not counted per
  recipient); groups don't yet carry their own budget into per-group brand
  suggestions (the total budget drives sampling).
- Suite (planner + seo + landing + gifting filter) 292/292; tsc clean.

### Gifting for just one person — 4 December 2026

User: "there should be option for buying for just 1 person".
- Event step (gifting): "Who is the gift for?" → **Just one person** /
  **A group of people** (+ count) replaces "Number of guests".
  `state.giftMode` ('one' | 'group'); when unset, `giftModeOf` infers 'one'
  from `guests === '1'`. One person sets guests '1' and one group of 1.
- Guests step (gifting, one person): heading "Your gift"; a single card
  (Who is it for? optional, budget, format, alcohol-free) — no counter, no
  groups; summary "One gift · N items — pick one drink" for a single bottle.
  Groups mode heading "Your recipients". A single bottle across several
  chosen drinks goes to the first in catalogue order — hence the hint.
- Event-step error for gifting: "Choose one person, or enter how many people
  you are buying for." Gifting page Q&A adds "Can I plan a gift for just one
  person?". Tests in `lib/giftingPlan.test.cjs`; suite 293/293.

## Occasion conversion audit pass — 5 December 2026

End-to-end conversion-lens audit of the occasions domain (wizard, all four
occasion pages, /events, request form, chat, server endpoints). Four fixes,
all small; design language unchanged, nothing restructured:

- **Cart-finish dead-end removed** (`wizard/steps/FinishChoice.tsx`): when the
  shop could not take a single line, the "Add to cart" button was permanently
  disabled and the agent request form never mounted (it appeared only after a
  successful add) — the customer was told to "send these after adding the
  rest", which was impossible. Now, when the stock check settles with zero
  cart lines and ≥1 blocked row, the request form mounts immediately with the
  whole list under "Send this list to our team instead."
- **Stock-check pool can no longer hang** (`wizard/useOccasionCart.ts`): the
  4-worker pool had no catch — one thrown product lookup left the plan on
  "Checking each product's stock…" forever with an unhandled rejection. Each
  want is now resolved under its own try/catch (failure = that row goes to our
  team as "Could not check this product") and the pool has a belt-and-braces
  `.catch` that settles unresolved wants the same way.
- **Sign-in returns to the page the planner is on**
  (`OccasionRequestForm.tsx`): `occasionReturnPath()` sends /events visitors
  to /occasions after sign-in — a different wizard scope, so their plan did
  not restore and no form was in sight. The sign-in link now uses the current
  pathname (+hash) once mounted; SSR keeps the occasion fallback for no-JS.
- **Mobile breakdown sheet is a proper non-modal dialog**
  (`wizard/EstimateSidebar.tsx`): it declared `aria-modal="true"` with no
  focus management or Escape. Now: focus moves to the close button on open,
  Escape closes, focus returns to the toggle button, and `aria-modal` is gone
  (the page behind stays live — same stance as the pane, unlike the
  PostSendChat modal, which is a true modal with a trap).

Tests: four new cases in `occasions.test.cjs` (dead-end form offered; a thrown
stock check settles as a blocked row instead of an endless spinner; /events
sign-in round trip keeps its return path; the sheet's dialog semantics).
Planner suite 19/19 here + chat 16/16 + lib 188/188 + corporate/gifting/
house-parties/catalogueOffers + events all green; platform typecheck clean,
lint 0 errors (51 pre-existing warnings), `test:shop` 192/192. Server
untouched: every `/api/occasion-requests` route is `protect` + `authorize`
gated with its own rate limiters — nothing public to allowlist.
