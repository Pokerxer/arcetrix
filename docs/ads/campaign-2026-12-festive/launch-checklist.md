# Launch checklist — nothing spends until its gate is ticked

Owner column: **H** = human in a browser/console (accounts, payments, legal);
**C** = can be done in this repo by Claude when asked.

## Google Ads build status (2026-12-03)

Account **468-920-9993 "DrinksHarbour"**, currency **USD** (NGN not offered; plan at ~₦1,500/$).
Both campaigns are built and **PAUSED** — nothing is spending. Enabling them is the owner's call
once §C/§D pass.

| Campaign | Id | Budget / bid | Contents |
|---|---|---|---|
| `dh-2612-search-main` | 24584139003 | $2.50/day, Max clicks, CPC cap $0.17 | 10 ad groups: Delivery Abuja, Champagne, Whisky, Cognac & premium spirits, Wine, Authentic original, Christmas hampers, Corporate gifts, Party stock-up, **Delivery Lagos**. Phrase/exact only, 8–11 kw each, 1 RSA each (12 H / 4 D), own landing page + `utm_content` |
| `dh-2612-search-brand` | 24595300783 | $0.20/day, Max clicks, CPC cap $0.06 | Ad group "Brand": 10 drinksharbour / drinks harbour kw → `/` |

Shared settings: Search Network only (Partners + Display off), AI Max / text customization /
URL expansion / auto-created assets off, goal = Purchases only, locations **FCT + Lagos
(state), Presence** — **Lagos added by owner request** (README §2 said Abuja-only; Lagos ads
carry no free-delivery claim because that perk is FCT-only). Shared negative list
`dh-negatives` (33 terms from google-ads.md, incl. `free`, `wholesale`, `distributor`) applied
to both. Account-level assets: 6 sitelinks (Gifts & Hampers, Corporate Orders, Champagne,
Whisky, Authenticity Guarantee, Delivery in Abuja), 6 city-neutral callouts, structured
snippet "Types", plus a pre-existing call asset.

Policy at build time: no disapprovals. Ads show "Eligible (limited) — Alcohol information";
"Request an exception" ticked for every flagged alcohol keyword. Re-check the Ads tab before
enabling.

**Focus pass (2026-12-03, owner asked to fix what holds the campaign back):**
- Ad groups **paused** inside the (still paused) main campaign so $2.50/day isn't split ten ways:
  Whisky, Cognac & premium spirits, Wine, Authentic original, Party stock-up, Delivery Lagos.
  **Left enabled:** Delivery Abuja, Champagne, Christmas hampers, Corporate gifts (+ brand campaign).
  Lagos stays in location targeting (owner asked for it); only the Lagos-specific group is paused.
  Re-enable the others after the top four have ~300 clicks of data.
- **Why GA4 `purchase` is Inactive:** read-only DB check — the 3 paid orders in the last 28 days were
  all taken by hand (2 `source:manual`, `originChannel:whatsapp`, bank transfer; 1 POS cash). **Zero
  website checkouts.** The tag isn't proven broken; the site simply hasn't sold online. Sales happen
  on WhatsApp — so WhatsApp clicks are the conversion that matters for now.
- **WhatsApp click tracking added (code, UNCOMMITTED, needs deploy):** one document-level listener
  (`client/apps/platform/src/lib/whatsappClickTracking.ts`, mounted in `AnalyticsTracker`) fires GA4
  `whatsapp_click` {contact_method, link_placement, page_path} on every wa.me / api.whatsapp.com link.
  Never sends the prefilled message. Consent-gated like all gtag events. Product order button tagged
  `data-wa-placement="product_order"`.
- **After deploy (H/C):** in GA4 mark `whatsapp_click` (and `generate_lead`) as key events → import into
  Google Ads as **secondary** conversions; when WhatsApp orders are confirmed, record them on the order
  (`originChannel:whatsapp` + UTM if known). Keep Max-clicks until ~15 tracked conversions exist.
- **Tracking follow-up (2026-12-03, later):** review found two gaps, both fixed: share links
  (`wa.me/?text=`, no phone — product/blog/referral share buttons) were counted as leads → now only
  links that open a chat WITH a number count; the site-wide floating button (`WhatsAppButton`,
  `window.open`) fired nothing → now calls `trackWhatsAppClick('floating_button')`. 3/3 tests pass.
  **Committed `04dfe67c` on local `main`, NOT pushed** (owner's choice: local main is 40 commits ahead
  of origin, so a push deploys all of them). Not live → `whatsapp_click` not yet verified in GA4.
  Still untracked: `ShopBottleRequest` in `ShopEngagement.tsx` (window.open; file is another
  session's uncommitted work).
- **GA4 + Ads conversions (2026-12-03, done):** GA4 544202400 → `whatsapp_click` + `generate_lead`
  created as key events via Events → Create event → **Create with code** (neither had fired in 28
  days, so there was no star to click), no default value, once per session. Google Ads → imported both
  (Contact / Submit lead form categories), no value, count One, then switched each to **Secondary**
  (the setup wizard greys Secondary out for a new goal's first action — it must be changed on the
  saved action). Verified list: purchase = only Primary GA4 action; both new ones Secondary, not in
  account-level goals. **Open:** pre-existing "AI-qualified call leads" (Call from Ads) is still
  Primary + in account-level goals (its goal is used by 0 of 2 campaigns) — owner to decide.
- **After the push:** open www.drinksharbour.com, click the floating WhatsApp button and a product
  "Order on WhatsApp" button, confirm `whatsapp_click` in GA4 Realtime / DebugView (`link_placement`
  floating_button / product_order); Ads status moves from "No recent conversions" within ~24h.

**Blue Label Reward promo (2026-12-04):** page live (`48953cba` + build fix `baa06e9d`). 11th ad group
"Blue Label reward" (id 205511256711) built in the paused main campaign; its RSA was **Disapproved
"Destination not working"** from a crawl during the 404 window — **appealed 2026-12-04** (ad-group scope,
"Appeal accepted"); then **ad edited + re-submitted 2026-12-04 ~04:00** (paths, +3 headlines, call goal off) → "Under review", ad strength Good, only Alcohol information (limited) left; check status before enabling. Popup ctaLink: **owner is changing it by hand** (agents don't touch it). See `promo-blue-label-reward.md` → Status.

**Campaign check (2026-12-11, read-only):**
- **Both campaigns are LIVE, not paused.** Change history: Dec 4 04:20 + 04:21 "Applied recommendation:
  Paused campaign → 1 campaign active" (twice, owner's Google login, web client). Dec 7 15:49 "Customer
  identity created" + "Terms and conditions accepted". Banner: "Complete advertiser verification — to
  keep running ads". ARCON and the other §C/§D gates were still open when they went live.
- Last 30 days: 670 impr, 61 clicks, **$10.12**, avg CPC $0.17, **0 conversions** (all conv. incl.
  secondary = 0). By ad group: Blue Label reward 40 clicks/$6.68; Delivery Abuja 14/$2.28;
  Christmas hampers 5/$0.82; Corporate gifts 2/$0.34; the 5 paused groups 0. Brand campaign ~0.
- Search terms: Blue Label group mostly matches **Don Julio / Casamigos price lookups** ("don julio
  price", "how much is don julio in nigeria", "casamigos price") → they land on the ₦1.5M reward page,
  an intent mismatch.
- **Fix built 2026-12-11 (owner approved the "two groups" option):**
  - Blue Label reward (205511256711): ad-group **phrase negatives `"don julio"` + `"casamigos"`**,
    live now. They also block that group's own keywords "don julio 1942 price", "buy don julio",
    "casamigos tequila price", [don julio 1942]. That's intended; the conflict warning can be ignored.
  - **Don Julio prices**, ad group **208499419171**, **PAUSED**. 11 keywords (phrase: don julio price,
    price of don julio, don julio 1942 price, price of don julio 1942, how much is don julio, don julio
    reposado price, don julio anejo price; exact: don julio price in nigeria, don julio 1942 price in
    nigeria, price of don julio in nigeria, how much is don julio in nigeria). RSA final URL
    `/brands/don-julio`, path don-julio/prices, 11 headlines / 4 descriptions, call goal unticked.
  - **Casamigos prices**, ad group **201502001423**, **PAUSED**. 7 keywords. Google refused "casamigos
    tequila price" and "price of casamigos in nigeria" (Alcohol information). They were dropped, and no
    exception was requested. RSA final URL `/brands/casamigos`, path casamigos/prices, 10 H / 4 D,
    call goal unticked.
  - Prices in the ads = storefront `websitePrice` on 2026-12-11: Don Julio 1942 70cl ₦345,000 / 1.75L
    ₦1,040,000, Añejo ₦160,000, Reposado ₦145,300; Casamigos Reposado ₦115,100, Añejo ₦122,500. No Don
    Julio Blanco or Casamigos Blanco listings exist. **If any of these prices changes, edit the RSA
    first** (a price mismatch is a policy and trust risk).
  - The ad-group create flow saves the group as **Enabled**. Both were paused within ~2 min of saving,
    while their keywords were still "Under review". There's no way to create one paused in the UI.
  - **Left for the owner:** enable the two groups when ready. Until then, Don Julio/Casamigos searches
    get no ad at all, since the negatives already removed them from Blue Label reward.
- `04dfe67c` reached origin/main in the 12-04 backlog push; **GA4 now shows `whatsapp_click` with
  stream data** → tracking verified live. No ad click has produced one yet.

Gotcha for future builds: the RSA editor's **Calls** section has "Add a phone call lead
conversion goal" pre-ticked; it silently re-adds the Phone-call goal. Untick it.

## A. Accounts (H)

- [ ] Google Ads account under an MCC; advertiser identity verification with CAC certificate + matching director ID (`docs/ads/google-ads-setup-runbook.md` §1–2). Account exists (468-920-9993, not under an MCC); **advertiser verification not yet done**.
- [ ] Account-level spend cap ₦120,000/month set in Google billing (Google share of the ₦200k budget). Payment profile set by owner; no spend cap set by Claude (billing is owner-only). Campaign budgets total $2.70/day ≈ $82/month.
- [x] Google Ads campaigns built and paused (see status table above, 2026-12-03).
- [x] Google Business Profile (2026-12-03): one profile, "DrinksHarbour.com", **Verified**, linked to Google Ads 468-920-9993 (all locations, 12/3/26). Owner decisions: keep that name; stay **delivery-only** (no address shown, service area Nigeria + FCT districts); hours stay Mon–Sat 24h, Sun 14:00–23:30; phone/WhatsApp 0704 800 4020. Primary category stays "E-commerce service": Google refuses Wine shop / Beer shop on a no-address profile ("requires a location customers can visit"), and "Liquor store" isn't offered at all. Description replaced with a factual version (authenticity guarantee, same-day Abuja, Lagos/other cities 1–2 days, age-verified 18+), **pending Google review**. Payments (2026-12-03, owner: cards + bank transfer): "Accepts credit cards" + "Accepts debit cards" = Yes, **pending Google review**; Google has no bank-transfer attribute; card brands left blank (not confirmed). Photos: owner uploaded `page-photos/dh-banner-owner.png` + `fb-profile-512.png` by hand 2026-12-03 (owner-reported; Google reviews before showing). Claude can't upload GBP photos — the Add photos dialog is a cross-origin iframe.
- [ ] Meta Business (portfolio **DrinksHarbour, business_id 1572814370939843**; 2FA required on new browsers). Done 2026-12-03:
  - [x] Business details: legal name **DrinksHarbour LTD** (set 2026-12-03 at the owner's request; company **not yet registered** — after CAC registration, match the exact certificate name; replaced the wrong "Drinks Harbour Ventures"), 39 Gana Street, Maitama, Abuja FCT **900271** (Maitama's postcode per postcode directories; the earlier 904101 was wrong — corrected in Business info 2026-12-03 at the owner's request), +2347048004020, https://www.drinksharbour.com. Owner's profile contact email admin@drinksharbour.com; owner chose support@drinksharbour.com as business email (not yet set anywhere in Meta).
  - [x] Facebook Page **DrinksHarbour, Page ID 1528910366967093** (profile id 61597289275428), category Wine, beer & spirits shop, 18+ bio; **age restriction = Alcohol-related**. Needs profile/cover photo before ads — **ready, owner-approved 2026-12-03**: `page-photos/fb-profile-512.png` (site app icon) and `page-photos/fb-cover-1640x624.png` (site logo.png on black). **Both uploaded and live 2026-12-03** via Claude in Chrome (Page now shows logo icon + logo-on-black cover). Cover then **replaced at the owner's request** with their own dark-red logo banner (`page-photos/dh-banner-owner.png`, 2560×1440, from the owner's DrinksHarbour_YouTube_Banner.png) — live 2026-12-03. The old "Drinks Harbour Juicery" page is not ours to use.
  - [x] Ad account **DrinksHarbour Ads, ID 1104682919271961**, **NGN**, Africa/Lagos, "My business". A Mastercard ••4441 already sits on the portfolio (owner's); Claude added no payment method and no limit.
  - [x] Dataset/pixel **DrinksHarbour Web, ID 1840756023778968**, connected to the ad account. Conversions API gateway auto-connect deliberately unticked. Goes into `NEXT_PUBLIC_META_PIXEL_ID` (B3) — not set in code/env yet.
  - [x] Domain drinksharbour.com already **Verified** in the portfolio (domain ID 1690514595361285) — no meta-tag/DNS change needed.
  - [x] Instagram **@drinksharbour, ID 17841413503075968**, added to the portfolio by the owner 2026-12-03 and connected to ad account DrinksHarbour Ads by Claude.
  - [x] WhatsApp **+234 704 800 4020** linked to the DrinksHarbour Page 2026-12-03 (owner entered the code) — click-to-WhatsApp ads can use it. Page WhatsApp button not added (owner's choice, prompt in Page settings → Linked accounts).
  - [ ] Business verification — **unblocked 2026-12-10: company registered.** Documents in the owner's ~/Downloads: `CERTIFICATE - DRINKSHARBOUR LTD.pdf`, `Status Report CAC - DRINKSHARBOUR LTD.pdf`, `MERMAT - DRINKSHARBOUR LTD.pdf`. CAC facts: name **DRINKSHARBOUR LTD**, private company limited by shares, incorporated 8 Dec 2026, registered address **39, Gana Street, Abuja, FCT, Nigeria, post code 900001** (RC/TIN on the certificate — owner types them if asked). TODO (owner asked 2026-12-10): set Meta Business info legal name = DRINKSHARBOUR LTD and address = 39, Gana Street / Abuja / Federal Capital Territory / 900001 (drop "Maitama"/900271), then Security Centre → verification → **Private company** → Registered → same details → owner: CAPTCHA + upload certificate → Submit. 2026-12-10 (Claude in Chrome): Business info edited to DRINKSHARBOUR LTD / 39, Gana Street / Abuja / FCT / 900001 and saved (not re-read after save); verification form filled — Nigeria → Private company → name DRINKSHARBOUR LTD (alt. Drinksharbour) → 39, Gana Street, Abuja, FCT 900001 (no locality) → +234 7048004020, https://drinksharbour.com/ → owner did the reCAPTCHA → Claude uploaded the certificate (Certificate/articles of incorporation) + CAC Status Report (Business registration or licence document, carries the address) → form reached 'Confirm email address' (@drinksharbour.com only); **owner finishing email code + Submit by hand**. Check Security Centre status next session.
  - Gotcha: any Meta "I agree to terms" tick/Create button must be the owner's own click (auto-mode blocks Claude).
- [x] Meta ad-account spending limit **₦80,000/month** (monthly reset on the 1st) set on 1104682919271961, 2026-12-03.
- [ ] Merchant Center **DrinksHarbour, ID 5828018823** (pre-existing account, checked 2026-12-03). Open: return policy save, feed.
  - [x] www.drinksharbour.com **Verified + Claimed** (already was; no DNS/code change).
  - [x] Business info: address corrected to 39 Gana Street, Maitama, Abuja 900271 (was "930271"); customer service = https://www.drinksharbour.com, support@drinksharbour.com, +2347048004020. MC has no legal-name field here, so the DrinksHarbour LTD / Drinks Harbour Ventures question did not arise.
  - [x] Shipping policy "Shipping Policy 9 25" (Nigeria, all products) changed by owner choice to **flat ₦2,500, 1–3 business days** (FCT rate; was ₦3,500/1–5 items + 8%/5% tiers, 0–2 days). MC can't hold per-state rates here, so Lagos (₦16–22k) / other states are understated — watch for shipping-mismatch flags.
  - [ ] Return policy "Standard for Nigeria" still says **defective-only** (status Verified). A corrected draft (defective + non-defective unopened, 7 days, free pickup, no restocking fee, 5-day refund) was entered but **not saved** — owner skipped the required "I confirm… matches my website" tick. Return-label options don't fit "we arrange pickup"; pick the closest when saving.
  - [x] Alcohol: MC has no alcohol/age setting to set (the "adult content" box is for sexual content — left unticked). Crawled products in Nigeria: **669/672 approved**, 3 not approved (unreviewed).
  - [x] Google Ads 468-920-9993 **Linked**. Business Profile "DrinksHarbour.com" **can't be linked**: MC says it "is already added to a different Business Manager profile" — owner to check which.
  - [ ] Products come only from the "Found by Google" crawl (672, source countries = Nigeria). MC also lists 13 foreign countries (UK 180 items etc., "missing shipping") that **can't be deleted** in MC; harmless, ignore.
  - [ ] Feed: `GET /api/feeds/google-merchant.xml` is **404** on www, api. and the u6md Vercel host (route only on `feat/ads-measurement*`, not deployed). Add a scheduled feed after §B1 merge + §B2 deploy.

## B. Tracking (C unless marked)

- [ ] B1. Review + merge `feat/ads-measurement` and `feat/ads-measurement-followups` (click-id/UTM capture on every page, paid `source`, Merchant feed, offline upload). **Do not merge commit `75b283da` (pixel removal) unchanged** — Meta needs its pixel (meta-ads.md).
- [ ] B2. Prod env on Vercel `drinks-harbour-u6md`: `FEED_SITE_URL` + `FRONTEND_URL` = `https://www.drinksharbour.com`; fix `NODE_ENV=development` → `production`; redeploy (H — Vercel console or CLI with approval).
- [ ] B3. Meta pixel id **1840756023778968** in platform env `NEXT_PUBLIC_META_PIXEL_ID`; `Purchase` fires with value/currency/content_ids, gated on marketing consent.
- [x] B4. Google Ads: import GA4 `purchase` key event as primary conversion (fast path), offline margin upload later. Done 2026-12-03: GA4 property 544202400 linked, "DrinksHarbour (web) purchase" is the primary (and only) campaign goal; enhanced conversions deliberately OFF (NDPA). **GA4 shows `purchase` Inactive (no purchases in 28 days)** — confirm it fires via B5 before trusting bids/reports.
- [ ] B5. **Test purchase:** land with `?utm_source=google&utm_medium=cpc&utm_campaign=test&gclid=TEST…`, buy through Korapay, read the `Order` back — UTM + click id present on all three checkout POST paths. Until this passes, no attribution report is trusted.

## C. Landing-page compliance (C + H)

- [ ] ABV shows on every advertised product. 4 known nulls — exclude from feed/catalogue until filled **from the bottle label** (never inferred): `kopke-decanter-10-years-old-tawny-porto`, `pinhook-kentucky-straight-rye-whiskey`, `the-lakes-whiskymakers-edition-limited-release-infinity`, `tomintoul-18-years-1783607934020`. Re-run the null-ABV query — new listings may have added more.
- [ ] Age gate on the storefront works on mobile; landing pages load < 3s on 4G.
- [ ] Feed price = storefront `websitePrice` for every item (mismatch = Merchant suspension).

## D. Legal — Nigeria (H)

- [ ] **ARCON pre-exposure vetting.** Under the ARCON Act 2022 every ad needs an Advertising Standards Panel certificate before exposure, including social/digital (court-confirmed April 2025); minimum fine for running unvetted is ₦500,000. Reported social-media vetting rates (2023): ₦7,500 standard (~7 days), ₦70,000 two-day, ₦100,000 one-day — **[verify current fees at advertcouncil.gov.ng]**. For a Dec 8 launch, submit the creative set by Dec 4 on the fast lane, or launch Search text ads first while social creative is vetted.
- [ ] Alcohol-specific provisions of the current Nigerian Code of Advertising Practice read and the creative checked against them (creative-and-copy.md "Never" list).
- [ ] First-order perk T&Cs page linked wherever the free-delivery offer is advertised.

## E. Go / no-go

Launch Google Search when A(Google) + B4 + C + D are done.
Launch Meta Sales when A(Meta) + B1 + B3 + B5 + D are done; until then Meta runs click-to-WhatsApp only.
Launch PMax/catalogue when B2 feed returns 200 and Merchant Center shows no item disapprovals above 5%.
