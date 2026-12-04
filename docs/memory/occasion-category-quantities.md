# Occasion category quantity calculator — 29 November 2026

Route: `/occasions`; no `/occations` route or rewrite was found. Preserve the
red/white six-step wizard and human-reviewed request flow. No AI or new payment API.

## Rules
- `src/lib/occasionQuantityPlan.ts` allocates servings before converting volume to
  units. `PLANNING_RATES` is the editable rate configuration. `wizardQuantities`
  fine/preview lines use it; legacy per-row `computeSuggestions` retains compatibility
  but ignores gender metadata. Adult men/women counts remain brief information only.
- Adults = total minus children. Alcohol percentage applies to adults. Selected
  alcohol categories share ONE pool; adding categories cannot multiply the pool.
  Category weight overrides normalise within alcohol / adult refreshment pools.
- Water always included. Children get water only because their ages are unknown;
  no alcohol, energy drinks, bitters, juice or soda are automatically assigned to them.
  This is a stock assumption, not a health/intake prescription. Age gate preserved.
- House defaults (corrected duration curve): 2 drinks per drinker in the first hour,
  1 each hour after, half-rate after hour 6 (marathon), × pace (relaxed ×.75,
  lively ×1.25) — so 4 mixed hours ≈ 5 servings/drinker, 1h = 2, 6h = 7, 12h = 10.
  250ml water/guest/hour, adult refreshment 250ml/non-drinker/hour or 125ml/drinker/hour;
  10% buffer, adjustable 0–30%. With no alcohol selected/weighted, all adults receive
  full refreshment rate. Non-finite/invalid event inputs never generate NaN quantities.
- Default alcohol weights: wine 50 / beer 30 / spirits 20 / ready-to-drink cocktails 10,
  normalised to the selected groups. Within a group, members divide the share by their
  typical consumption weights (drinks.ng per-guest coefficients: red 1.2 vs white 0.8,
  gin/whisky 1.2 ≫ tequila/rum 0.5, soft 0.6 > juice/malt 0.3, champagne 1.3 vs
  sparkling 0.7). They are defaults, not Nigerian population statistics. Every
  category can be reweighted (including zero).
- Assumed single-container sizes/pours are labelled. Final unit count rounds UP,
  with no automatic case rounding. Mixed drinks and syrup need recipe review.

## Energy drinks correction
Energy drinks are a separate opt-in pool, never an hourly refreshment share.
`energyDrinkersPct` defaults to 0 and persists in wizard state. Plan one assumed
250ml can per interested ADULT per EVENT plus the selected buffer; no children,
no duration multiplier, no relative category weight override. `PLANNING_RATES`
contains the editable cans-per-adult-per-event assumption. Exclude energy from
"Let our team decide" defaults; retain the category and manual list adjustments.
Category card explains that interest must be set. Selected category reveals the
adult-interest percentage field. The same option feeds previews, list reseeding,
sidebar, budget and brief notes. This is procurement math, not an intake guideline.

## Budget exception to older quantity-only UI rule
The user's explicit request authorises a read-only catalogue budget illustration.
`wizard/CategoryPlanningDetails` requests public search offers, uses existing
`purchasableOffers` eligibility/NGN prices, actual measured sizes and purchase stock
limits. Unknown/ambiguous multipacks, cocktail recipes and bitters stay unquoted.
`occasionBudgetPlan` uses integer kobo, funds water then adult refreshments then
alcohol, chooses best coverage within that category and lower cost for equal coverage.
One offer per category; 12-product sample, not global price optimisation; never a
checkout quote. Missing offers/stock/budget show uncovered servings, not fake savings.
Delivery, staff, ice and manually added bottles are outside the subtotal.

Copying funded units replaces prior automatic/funded lines and keeps manual lines,
within the existing 20-entry limit. It uses names, measured sizes and quantities;
no price data enters the request. Copied funded lines stay fixed after input changes;
the UI says to refresh/copy again. Exact budget travels in the existing budget field
(zero is explained in notes because that API field accepts positive amounts only).
Generic suggestions stay separate, clearly labelled as reference when using own list.
Review no longer adds suggested quantities to copied-list totals.

## Sources, verification, changed files
See `docs/superpowers/specs/RESUME-occasion-category-quantities.md` for the complete
research links, file inventory and verification outcomes. No commits or deployments.

## Whisky / champagne / sparkling — corrected model (supersedes the whisky-cap section)

The user rejected the separate whisky cap (20% of drinkers × 2 pours). Whisky is now
a normal spirits member of ONE shared alcohol pool: pool = adult drinkers × duration
curve (2 first-hour drinks + 1/hour after, half-rate after hour 6, × pace). Adding
categories REDISTRIBUTES the pool; it never multiplies it. Whisky alone takes the
whole pool (48 drinkers × 5 servings at 4 mixed hours = 240 × 45ml = 15 bottles);
whisky + vodka split the spirits share by consumption weight (1.2 : 1.1); adding
wine shifts demand to wine (wine 50 / beer 30 / spirits 20 / RTD cans 10, with red
1.2 vs white 0.8 inside wine). The user's illustrative yields hold: wine ≈ 1 bottle
per 2 participating adults (60 drinkers → 48 bottles), spirits ≈ 1 per 4–5, beer ≈
1–2 containers per drinker, water ≈ 2 bottles/guest. Male/female counts stay
brief-only metadata; the adult drinker % applies to ADULTS only (300 guests with
50 children = 250 adults). RTD cocktails are single-serve 250ml cans, never treated
as 750ml bottles of concentrated spirits.

Champagne and sparkling remain one SHARED 90ml toast per adult drinker, explicit
choice, deducted from the pool so sparkling never duplicates bar demand; no toast
duplication when both are selected. Throughout-event mode uses 150ml and joins the
wine share of the bar weights. Water stays for everyone; children get water only.
Budget gaps stay explicit (`occasionBudgetPlan` funds what it can and reports the
shortfall — never silently shrinks demand). "Enough stock" means enough for the
estimated event demand, not consumption encouragement. Source: Total Wine March 2026
wedding booklet (2 first-hour drinks rule, 3oz sparkling toast, ~16 1.5oz whisky
pours/750ml): https://www.totalwine.com/site/binaries/content/assets/pdfs/weddings/0326_twm_weddings_booklet_web.pdf

## Live automatic plan correction (supersedes reference/copy behaviour above)
`wizardLivePlan.ts` derives a complete live request list in automatic mode. Selecting
or removing a category inserts/removes the actual request row immediately; guest,
hour, pace and preference changes recalculate all rows. No Add/copy step is needed.
The sidebar, session save, review and request use the SAME quantities and assumed
sizes. Stepper overrides belong to an exact planning-input signature and reset
when those inputs change; gender does not invalidate quantities. No categories
selected means an empty plan, not an invented full-bar selection.

Old saved own-mode lists consisting entirely of generated (`fromSuggestions` or
`funded-*`) rows migrate to automatic on restore, per the user's explicit request.
Manually entered lists retain their mode. Manual mode displays only its actual list,
with no competing category estimate or inferred alcohol chart. A clearly labelled
switch replaces it with automatic guest quantities. Choosing manual editing takes
a snapshot of the live list. Copying a budget sample remains an explicit manual
snapshot; the budget gaps remain visible. Automatic quantities represent required
stock, never a claim that an insufficient budget covers it.

Files: `wizardLivePlan.ts` and its tests; wizard shell, build step, review/sidebar,
`wizardState` input-signature persistence and occasion interaction tests. Latest
verification and resumable context in the RESUME document.

## Types-first selection (29 Nov, latest)

The wizard gained a "Drink types" step before categories: Wine, Beer & cider,
Spirits, Champagne & Sparkling, Non-alcoholic — the five pool groups. Choosing a
type preselects its usual drinks (Spirits → gin + whisky + brandy & cognac);
the Categories step then shows ONLY those types' categories. Types are explicit
wizard state (`types: WizardTypeId[]`), derived from categories when restoring
old saved plans; the quantity engine and pool math are untouched.

The fine-category catalog grew to 28 cards covering every drink family in the
platform's Category enum: rosé wine, fortified & dessert wine (60ml pours),
cider (500ml), brandy & cognac, sake & soju, tequila & mezcal, liqueurs +
aperitifs & digestifs, ready-to-drink cocktails, yogurt & milk drinks (500ml),
coffee & tea (flasks), palm wine & traditional (sold by the litre), and bitters
as its own card (50ml shots / 200ml; adults-only refreshment volume). Honest
card copy handles the conditional ones: energy opt-in, mixers show "pours with
spirits", syrups are staff-quantified. Per-card previews show an unselected
drink's ALONE quantity (adding categories redistributes the shared pool, so
previewing inside the selection would shrink other cards' numbers).

### Type-level sidebar on the types step

`wizardLivePlan.liveTypeLines` aggregates the same live plan by wizard type, so
the EstimateSidebar on the TYPES step shows per-type rows (Wine ≈, Beer & cider
≈, Spirits ≈ …) instead of fine categories — categories are not refined yet at
that point. Same derivation and totals; the categories/build steps keep
per-drink rows. Sidebar icon lookup falls back to `TYPE_ICONS`; the types step
passes its own empty hint ("No types chosen yet…").

### Per-type quantity steppers (30 Nov)

Selected type cards on the types step carry a −/＋ stepper (×0.5–×10, 0.25
steps) that scales the type's member drinks proportionally inside the shared
pool. `typeScales` is wizard state, part of the planning-input signature, and
travels to previews, build list, budget and brief notes. Energy drinks never
scale; mixers inherit the Spirits scale; removing a type removes its
adjustment. The card shows computed units plus "usual ≈ N" at ×1.

### Types-step price estimate (30 Nov)

`useCatalogueOffers` (wizard/useCatalogueOffers.ts) is the shared public-offer
fetch behind the budget breakdown and the types step. Each selected type card
shows `Catalogue ≈ ₦X` for its members with an explicit stock-gap marker, and a
total strip shows the full-plan estimate (water included, unpriced drinks
counted). Read-only sample prices; never a checkout quote; nothing priced
enters the request.

### Beer estimate fix (30 Nov)

`isGiftPackaging=false` on the public product search silently dropped beer: the
legacy `productService.searchProducts` filter wrote `isGiftPackaging: false`
verbatim, and Mongo equality doesn't match documents where the field is absent
(older beer products predate it; wine products carry it explicitly). Fixed both
service files to use `{ $ne: true }` for the false case, and the wizard's
`useCatalogueOffers` no longer sends the param at all — its client-side
`product.isGiftPackaging` filter is authoritative. Verified live: the beer
search returns 15 purchasable single-serve offers (Guinness ₦1,700/450ml,
Budweiser ₦1,200/440ml, …), so the Beer & cider type card now prices.

### Budget-steered sample (30 Nov)

`budgetCap` (occasionBudgetPlan.ts) converts the stated budget (exact amount or
band upper bound) into a working cap. `useCatalogueOffers(categories, budget)`
adds `sort=price_low` under a cap — cheap picks first — and the types step +
budget breakdown cap their quotes at it. Gaps stay explicit ("₦X over even with
the cheapest catalogue picks"); quantities never shrink silently.

### Categories-step card prices (30 Nov)

CategoriesStep owns the catalogue fetch (useCatalogueOffers with the budget
cap) and passes it to CategoryPlanningDetails via offersState; the hook's
`enabled` flag prevents double-fetching when a step provides its own. Each
category card shows its quantity plus `Catalogue ≈ ₦X` priced from that drink's
sample offers, with explicit stock-gap markers and no fake prices for unpriced
drinks. Gifting/bulk still show preferences, not quantities.

### Categories steppers + total (30 Nov)

Category cards now carry ±1 steppers writing the same `state.suggested`
override source as the build step (signature-stamped, resets on input change).
A total estimate strip under the grid shows units, catalogue cost (steppers
applied, priced in bottle space), unpriced drinks, and the explicit budget
verdict. Quantities never shrink silently to fit a budget.

### Per-type price range (30 Nov)

Types step cards carry a Cheap/Standard/Premium segmented control
(`state.priceTiers`). The tier chooses the sample order per type: cheap →
price_low, premium → price_high, standard → relevance; a stated budget alone
implies cheap. Explicit tiers win over the budget default. Deliberately
outside `planningInputKey` (never resets quantity steppers). Brief notes carry
the positioning to staff.

### Timeout classification in the sample fetch (1 Dec)

A `red-wine` sample failure surfaced as `AbortError: Fetch is aborted` in the
dev console: the 12s `signalWithTimeout` timer fired, but Safari's fetch throws
its own generic AbortError instead of the `TimeoutError` reason passed to
`abort()`, so the worker catch could not tell "our timeout" from a genuine
failure and stack-traced it — even though the hook already auto-retries once
and then shows the honest "Retry" status. Fix: `timedSignal(signal, ms)` in
`lib/abortSignal.ts` exposes `didTimeOut()` (tested in
`src/lib/abortSignal.test.cjs`); `useCatalogueOffers` workers now warn one line
for timeouts, keep `console.error` for genuine failures, and stay silent when
the effect unmount aborted. `signalWithTimeout` is a thin wrapper over it, so
the other four call sites are unchanged.

### Build-step brand picker (30 Nov)

With planMode 'myself', the build step is drinks.ng's two-panel picker: left
rail of selected categories, right panel of real sample products (steppers,
unit prices, subtotals, "Recommended: N" header, category total). Edits write
`productQuantities` + `productPicks` (identity only, never prices) stamped
with the planning-input signature. When picks are active the derivation
replaces the category's generic row with the summed product quantities and
emits product request rows (name/size/qty, no prices). Categories without
offers keep an inline category stepper. One shared offer fetch feeds picker,
budget breakdown and prices.
