# Google Ads plan — Festive 2026

> **Budget update 2026-12-03 (₦200k/month total):** Google gets ₦120k.
> Run **Campaign 1 (brand, ₦5k)** and **one merged Search campaign (₦115k)**
> containing the Campaign 2 + Campaign 3 ad groups — at this budget a single
> campaign pools data faster. Weight festive ad groups Dec 12–23 by pausing
> the lowest-intent intent groups (Wine, Authentic) that week if budget is
> limited by 11am. **Campaign 4 (PMax) is parked** until budget rises
> (README §4). Per-campaign figures below are the original ₦500k plan.

Inherits objective, budget and decision rules from [`README.md`](./README.md).
Eligibility re-checked 2026-12-03 after the 30 Sep 2026 policy change: Nigeria is
on Google's alcohol location list for both **sale** and **branding** ads, with no
ABV cap, no Nigeria-specific age rule and no certification
(`support.google.com/adspolicy/answer/6012382`). Landing pages must still show
ABV for every drink ≥0.5% (see launch checklist).

## Account settings (all campaigns)

- **Location:** Abuja / FCT, "Presence: people in or regularly in" (not "interest in").
- **Language:** English. **Networks:** Search only on Search campaigns (Display partners OFF).
- **Age exclusion:** exclude 18–24 where the age bracket option is available on the campaign type (brand-safety margin above the legal 18).
- **Ad schedule:** all hours, review hour-of-day after 2 weeks.
- **Conversion goal:** `purchase` (primary). Requests/WhatsApp clicks = secondary, *not* bid-optimised.
- **Assets on every campaign:** sitelinks (Gifting, Corporate orders, Champagne, Whisky, Authenticity guarantee, Delivery in Abuja), callouts ("Authenticity guaranteed", "Age-verified delivery", "Free delivery on first order over ₦50k – FCT"), structured snippet (Types: Wine, Champagne, Whisky, Cognac, Gin, Tequila, Beer, Non-alcoholic), call asset if a staffed line exists.

## Campaign 1 — `dh-2612-search-brand` (₦15,000)

Exact/phrase: `drinksharbour`, `drinks harbour`, `drinksharbour abuja`, `drinks harbour delivery`.
Landing: `/`. Max clicks, CPC cap ₦80. Purpose: own the brand result cheaply.

## Campaign 2 — `dh-2612-search-intent` (₦110,000)

One ad group per buying intent, each to its most specific page. Phrase + exact match only at launch (no broad until 30+ purchases).

| Ad group | Example keywords | Landing page |
|---|---|---|
| Delivery Abuja | buy drinks online abuja · alcohol delivery abuja · drinks delivery abuja · liquor store abuja · wine shop abuja | `/delivery/abuja` |
| Champagne | buy champagne abuja · moet price abuja · champagne delivery abuja · veuve clicquot abuja | `/shop?category=champagne` |
| Whisky | buy whisky abuja · single malt abuja · scotch whisky price nigeria · jameson price abuja | `/shop?category=whisky` |
| Cognac & premium spirits | hennessy price abuja · cognac abuja · buy tequila abuja · don julio abuja | `/shop?category=spirits` |
| Wine | buy wine abuja · red wine delivery abuja · wine store near me (geo Abuja) | `/shop?category=wine` |
| Authentic / original | original drinks abuja · where to buy original hennessy · authentic wine abuja | `/authenticity-guarantee` → strong shop CTAs |

Brand-name keywords (Hennessy, Moët…) may trigger trademark limits in ad text; use them as **keywords only**, never in headlines, unless the brand owner authorises.

## Campaign 3 — `dh-2612-search-festive` (₦65,000; weighted Dec 12–23)

| Ad group | Example keywords | Landing page |
|---|---|---|
| Christmas hampers | christmas hampers abuja · drinks hamper abuja · wine hamper abuja · christmas gift box abuja | `/occasions/gifting/hampers` |
| Corporate gifts | corporate gifts abuja · end of year gifts for staff · client gifts abuja · bulk wine for corporate gifts | `/occasions/corporate/client-gifts`, `/occasions/gifting/corporate-gifts` |
| Party stock-up | drinks for party abuja · party drinks package · drinks for wedding abuja · bulk drinks abuja | `/occasions/house-parties`, `/bulk-drinks` |
| New Year (Dec 26–Jan 1) | champagne for new year · new year party drinks abuja | `/shop?category=champagne` |

Corporate/hamper clicks produce mostly **requests**, not instant purchases — judge them on cost per request and request-to-order rate, not ROAS.

## Campaign 4 — `dh-2612-pmax-shopping` (₦90,000, only after the feed is live)

- Feed: `GET /api/feeds/google-merchant.xml` (on `feat/ads-measurement`, not on `main` yet) → Merchant Center scheduled fetch.
- **Exclude** the 4 products with no ABV (launch checklist §C) via a custom label or listing-group exclusion.
- Listing groups by category; split out Champagne + Cognac/Whisky (highest basket value) from Beer/Non-alcoholic (low AOV — exclude beer/soft drinks under ₦10k from PMax so it can't spend on cheap baskets).
- Asset group 1 "Festive gifting" (gift-box/hamper imagery), asset group 2 "Party & celebration". Audience signals: site visitors, purchaser list (customer match once >1,000), search themes from Campaign 3.
- Bidding: Maximize conversion value. Add target ROAS only after 30 purchases.
- Brand exclusion list: `drinksharbour` (so PMax doesn't claim brand searches).

## Bidding progression

1. Weeks 1–2: **Maximize clicks** with CPC cap ₦250 (intent) / ₦200 (festive) — gathers data on a small budget.
2. After ≥15 purchases in 30 days: **Maximize conversions**.
3. After ≥30 purchases: **Target CPA ₦6,000** (from README §3).

## Shared negative keyword list `dh-negatives`

`job · jobs · vacancy · recruitment · salary · recipe · how to make · homemade · history · meaning · lyrics · song · wallpaper · png · logo · free · rehab · addiction · side effects · manufacturer · distributor job · factory · franchise · beer parlour · bar near me · club near me · lounge · nightclub · hotel · kids · non drinkers` — plus `wholesale`, `distributor` on retail campaigns (B2B is a separate ERM campaign, not this one). Add search-term negatives at every review.

## Responsive search ad template (per ad group)

15 headlines / 4 descriptions from [`creative-and-copy.md`](./creative-and-copy.md). Pin one headline per ad group in position 1 matching the ad group (e.g. "Champagne Delivered in Abuja"); leave the rest unpinned. Final URL carries UTMs: `?utm_source=google&utm_medium=cpc&utm_campaign=dh-2612-search-intent&utm_content={adgroupid}` (or set as a tracking template).
