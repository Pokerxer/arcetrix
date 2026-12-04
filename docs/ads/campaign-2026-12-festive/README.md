# DrinksHarbour paid campaign — Festive 2026 → Q1 2027

**Status (2026-12-03):** strategy written, nothing launched. No ad account is
connected to this project; every console step is a human step (see
[`launch-checklist.md`](./launch-checklist.md)).

Files in this folder, one concern each:

| File | What it holds |
|---|---|
| `README.md` (this) | Objective, economics, budget, phases, KPIs, decision rules |
| [`google-ads.md`](./google-ads.md) | Search + Performance Max/Shopping structure, keywords, negatives, bidding |
| [`meta-ads.md`](./meta-ads.md) | Facebook/Instagram/WhatsApp structure, audiences, catalogue |
| [`creative-and-copy.md`](./creative-and-copy.md) | Angles, headlines, primary text, asset specs, banned themes |
| [`launch-checklist.md`](./launch-checklist.md) | Compliance + tracking gates that must pass before spend |

Related: `docs/ads/google-ads-setup-runbook.md` (account/feed runbook),
`.agents/product-marketing.md` (positioning, voice, guardrails).

---

## 1. Objective and one primary action

- **Objective:** profitable *first orders* from adults in Abuja/FCT during the
  December peak, then turn them into repeat buyers in January.
- **Primary action:** a completed, paid storefront order (`purchase`).
- **Secondary action (gifting/corporate only):** an occasion request
  submitted, or a WhatsApp conversation started. These are leads, not sales —
  report them separately, never add them to purchase ROAS.

## 2. Why this shape

1. **Timing.** December is the year's biggest drinks window in Nigeria
   (Christmas, end-of-year corporate gifting, parties, New Year). Every day of
   setup delay costs peak demand, so the plan has a fast path (§5, Phase 0).
2. **Abuja only for sales.** Delivery is fastest from the Maitama store and the
   approved first-order free-delivery perk is FCT-only. Lagos waits until
   Abuja hits target CPA for two consecutive weeks.
3. **Intent first, then reach.** Google Search catches people already looking
   ("buy whisky Abuja", "Christmas hampers Abuja") — cheapest first customers.
   Meta creates demand and retargets the visitors Google brought in.
4. **Authenticity as the wedge.** Fake drinks are a well-known worry for
   Nigerian buyers; the site already publishes a written authenticity
   guarantee (`/authenticity-guarantee`). That is the differentiator to lead
   with, not price.
5. **No invented discount.** The only approved offer is the existing
   **free delivery on a first purchase** — signed-in, ₦50,000 minimum
   subtotal, fee waived up to ₦5,000, FCT only (`server/services/firstOrderPerk.helpers.js`).
   The ₦50k threshold doubles as an AOV lever for party/gift baskets. Any new
   promotion needs a written, approved terms change first.

## 3. Unit economics — the number everything is judged against

The marketplace earns commission (~13% blended) on vendor stock and a retail
margin on direct (Wyn City) stock. Working assumptions, **[verify] against the
last 90 days of real orders before launch**:

| Input | Assumption |
|---|---|
| First-order AOV from paid traffic | ₦45,000 (pushed by the ₦50k free-delivery threshold) |
| Contribution margin per order | ~18% → ≈ ₦8,100 |
| Orders per new customer in 90 days | 1.5 |
| 90-day contribution per new customer | ≈ ₦12,000 |

**Target CPA (cost per first purchase): ₦6,000. Hard ceiling: ₦9,000.**
Above ₦9,000 the customer loses money even after a repeat order. Recompute
both numbers as soon as real margin and repeat data exist; this table is the
only place they live.

## 4. Budget — ₦200,000/month (owner's figure, set 2026-12-03)

≈ ₦6,700/day. At a ₦6,000 target CPA that buys roughly **25–35 first
purchases a month** — too few for Meta's Sales optimiser (it wants ~50
conversions a week per ad set) and too few for Performance Max to learn. So the
money is concentrated where it converts without a learning phase:

| Line | Monthly | Daily | Notes |
|---|---|---|---|
| Google Search — intent + festive | ₦115,000 | ₦3,800 | The engine. One campaign, ad groups from google-ads.md |
| Google Search — brand | ₦5,000 | ₦170 | Protect the name cheaply |
| Meta click-to-WhatsApp (gifting/party/corporate) | ₦50,000 | ₦1,700 | Works with no pixel; Nigerian buyers order on WhatsApp |
| Meta retargeting (site visitors) | ₦30,000 | ₦1,000 | Only once the pixel is live; until then add it to WhatsApp |
| **Total** | **₦200,000** | ≈ ₦6,700 | |

**Deliberately not running at this budget:** Performance Max/Shopping, Meta
cold-prospecting Sales campaigns, separate test reserve. Each would split
₦200k too thin to learn anything.

**When to add them:** after two consecutive weeks at or under target CPA on
recorded purchases, raise the budget and add, in this order: Meta Sales
prospecting (₦100k+), then PMax (₦90k+, needs the live feed). If the budget
can't rise, keep this shape and move money between the four lines on recorded
purchases only.

**Platform caps to set:** Google account spend limit ₦120,000/month; Meta
ad-account spending limit ₦80,000/month.

## 5. Phases

| Phase | Dates | Goal |
|---|---|---|
| 0 — Gates | Dec 3 – Dec 7 | Accounts, tracking, ARCON fast-track vetting, test purchase read back (see checklist) |
| 1 — Festive push | Dec 8 – Dec 24 | Gifting, corporate, party stock-up; Search + Meta prospecting; budget weighted to Dec 15–23 |
| 2 — New Year | Dec 26 – Jan 1 | Party/celebration angle; champagne & spirits; retargeting heavy |
| 3 — January retention | Jan 2 – Jan 31 | Shift Search budget from festive to everyday intent; retarget buyers (repeat, loyalty points); January demand is lower, so spend may under-deliver — that's fine |
| 4 — Valentine's / scale | Feb 1 – Feb 14 | Wine/champagne gifting; consider Lagos if Abuja met target CPA 2 weeks running |

**Fast path if Phase 0 slips:** GA4 is already live in production
(`NEXT_PUBLIC_GA_MEASUREMENT_ID` set). Google Ads can import the GA4
`purchase` key event as its conversion, so **Search can launch on GA4
tracking alone** without the unmerged `feat/ads-measurement` branch. At
₦200k/month the Meta plan is click-to-WhatsApp first anyway, so Meta also
launches without the pixel; only the ₦30k retargeting line waits for it.

## 6. KPIs and reporting

Report weekly, in ₦, with the date range and the conversion denominator.

| KPI | Target | Source of truth |
|---|---|---|
| CPA (first purchase) | ≤ ₦6,000 | Platform conversions, cross-checked with `Order` rows carrying UTM/click id |
| Contribution ROAS | ≥ 1.3 (90-day) | Margin, not gross revenue |
| Paid AOV | ≥ ₦45,000 | Orders with `utm_source` google/meta |
| Search CTR | ≥ 5% | Google Ads |
| Meta link CTR | ≥ 1.0% | Ads Manager |
| Landing → purchase CVR | ≥ 1.5% | GA4 |
| Leads (requests + WhatsApp chats) | count + cost per lead | Requests queue / WhatsApp orders |

**Do not trust attribution until the launch checklist's test purchase shows
UTM + click id on a real `Order`.** Before that, `Order.utmSource` is empty on
nearly every order and paid Google clicks are indistinguishable from organic.

UTM convention (all ads): `utm_source=google|meta`,
`utm_medium=cpc|paid_social`, `utm_campaign=dh-2612-<campaign>`,
`utm_content=<ad-or-creative-id>`.

## 7. Decision rules (check every Monday and Thursday)

- **Kill an ad** when CTR is below half its KPI after 1,500 impressions.
- **Pause a keyword / ad set** that has spent 2× target CPA (₦12,000) with no purchase.
- **Scale an ad set** that is under target CPA with ≥5 purchases: +20% budget,
  no more than once every 3 days (bigger jumps reset learning).
- **Add negatives** from the search-terms report every review.
- **Move money between channels** only on recorded purchases, never on clicks.
- Changes to spend, bidding, targeting or status are made by a human, or by
  Claude only when explicitly told to in that session.
