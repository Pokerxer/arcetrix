# Promo ad — Blue Label Reward (spend ₦1.5M → free JW Blue Label 70cl)

Owner-confirmed 2026-12-04: retailer promotion by DrinksHarbour; qualifying = any of the 8 Diageo
brands on the flyer; brand names may be used in ad text. Flyer = popup banner `6b084b8c4be9da31480ba450`
(active, ~40s delay, ctaLink currently a `/search-result?query=…` brand search).

## Landing page (LIVE since 2026-12-04 ~02:35)
`client/apps/platform/src/app/promotions/blue-label-reward/page.tsx` → `/promotions/blue-label-reward`.
Offer in the H1, how-to-claim steps, 8 brand links (`/brands/<slug>`), authenticity block, numbered T&Cs,
WhatsApp claim button (`data-wa-placement="promo_blue_label"` → counted by `whatsapp_click`).
Verified locally: 200, title, offer, brands, terms, wa.me link, canonical.

**Terms written as assumptions — owner to confirm before ads run:** single order; after discounts,
excl. delivery; one reward per order; claim via WhatsApp; cancelled/refunded orders lose the reward;
no end date ("limited time, while stocks last"). If any differ, edit `terms` in the page.

Why a page and not the popup: Google requires the advertised offer to be visible on the landing page;
a popup that appears after 40s doesn't count, and the flyer is image-only.

## Status 2026-12-04 (~02:45)
- **Page live:** first deploy of `48953cba` failed tsc on `popup-banner.test.tsx:155` (test-only type
  error from `0e160c78`; `next build` type-checks test files). Fixed in `baa06e9d` (fetch mock typed
  `(url, _options?: RequestInit)`), pushed with owner OK → `/promotions/blue-label-reward` = 200 for
  AdsBot-Google, AdsBot-Google-Mobile and Android Chrome; offer + T&Cs visible.
- **Ad group built:** "Blue Label reward", id **205511256711**, in `dh-2612-search-main` (campaign still
  **PAUSED**; ad group itself Enabled like the other focus groups). 14 kw exactly as below, 1 RSA
  12 H / 4 D exactly as below, final URL with UTMs (verified), phone-call lead goal unticked,
  "Request an exception" ticked for the Alcohol-information keywords.
  Gotchas hit: the RSA Final URL field came **pre-filled** (`https://www.drinksharbour.c…`) and typed text
  appended to it → clear it first; the phone-call goal box **re-ticked itself** after a re-auth — check it
  right before saving.
- **Ad "Destination not working" — APPEALED 2026-12-04 ~03:20** (re-checked page = 200 first). Ad → status
  hover → Destination not working → Appeal → "Made changes to comply with policy", scope "Affected ads in this
  ad group (Blue Label reward)", good-faith attestation ticked (user authorised this in chat 2026-12-04) →
  Submit → toast "Appeal accepted"; panel now shows **Track appeal** (Tools → Policy manager). Ad status still
  **Not eligible / Disapproved** until Google's review finishes; Alcohol information (limited) is expected and
  not appealed. Campaign still **PAUSED**. Re-check the ad status before the owner enables anything.
- **Ad fixed + re-submitted 2026-12-04 ~04:00** (ad id unchanged, 833742386135). Editor showed: (1) Final URL
  "Destination not working" (Platform: Android) = the only disapproval, a stale crawl from the 404 window;
  (2) "Alcohol information" (limited, not a disapproval) on H "Free Johnnie Walker Blue Label" and D1/D2;
  (3) ad strength Average ("include popular keywords in headlines"), 12/15 headlines, empty display paths;
  (4) Calls → "Add a phone call lead conversion goal" ticked. Pre-check: final URL (with UTMs) = 200 for
  normal UA, AdsBot-Google and Googlebot; title/H1 carry the offer, T&Cs + "while stocks last" in HTML,
  robots.txt allows `/promotions/`. Changes saved: paths **Blue-Label / Reward**; 3 headlines added —
  "Buy Johnnie Walker Blue Label", "Don Julio 1942 & Casamigos", "Ciroc, Baileys & Tanqueray"; call goal
  unticked. Spec headlines/descriptions unchanged (no character, symbol or capitalisation flags were shown;
  ₦ accepted). After save: status **Not eligible — Under review, Campaign is paused** (no longer
  Disapproved); editor shows only 1 policy item (Alcohol information), URL error gone, ad strength **Good**.
  No "Request an exception" control was offered for the alcohol flags — it's a restricted-category
  limitation, not a disapproval, so there's nothing to appeal. Campaign goals still "Purchases" only
  (verified in campaign settings); the Calls checkbox shows ticked again whenever the editor re-opens —
  a UI default, not saved state. Campaign still **PAUSED**. Re-check the status once Google's review ends.
  Owner then received Google's "Disapproved — Alcohol information, Destination not working" email; at ~04:20
  the Ads UI still showed **Under review** (the email reflects the pre-edit disapproval). Re-verified: URL 200 for
  AdsBot-Google, AdsBot-Google-Mobile, HEAD, no UA; http/non-www redirect cleanly; middleware has no geo/bot
  blocking; **Google Rich Results Test (smartphone, Google IPs) "Crawled successfully" Dec 4 04:18**. If the
  review still lands on "Destination not working", appeal from the ad's Status hover — the page is not the cause.
- **Popup ctaLink — OWNER DOING IT BY HAND (decided 2026-12-04).** Agents must not touch it. Background: Chrome's admin session is still `tenant_staff` (re-checked 03:20). The deployed admin (`admin.drinksharbour.com`, API
  `backend.drinksharbour.com`) lists only 3 hero banners; `GET /api/banners/6b084b8c…` → **404 for the
  signed-in account** (tenant-scoped; `adminScope` adds `{tenant}` unless role is super_admin/admin), and
  the popup is a platform banner. Direct DB access was refused. Needs a platform super_admin session (Banners
  → edit → CTA link) or the owner's own DB edit — change only `ctaLink` to `/promotions/blue-label-reward`.
  Old value: `/search-result?query=ciroc%20baileys%20walker%20Casamigo%20Julio%20tanq%20singleton`.

## After deploy
1. Point the popup's ctaLink at `/promotions/blue-label-reward` (admin → Banners), so popup clicks see terms.
2. Build the ad group below in `dh-2612-search-main` (campaign stays PAUSED; owner enables).

## Ad group "Blue Label reward" (Search, phrase + exact)
Final URL: `https://www.drinksharbour.com/promotions/blue-label-reward?utm_source=google&utm_medium=cpc&utm_campaign=dh-2612-search-main&utm_content=blue-label-reward`

Keywords (do NOT use "free" — it's in `dh-negatives`):
"johnnie walker blue label price", "buy johnnie walker blue label", "blue label whisky abuja",
"blue label whisky lagos", "johnnie walker price in nigeria", "don julio 1942 price", "buy don julio",
"casamigos tequila price", "ciroc vodka price", "baileys price in nigeria", "singleton whisky price",
"tanqueray gin price", [johnnie walker blue label], [don julio 1942]

Headlines (≤30):
Free Johnnie Walker Blue Label · Spend ₦1.5M, Get Blue Label · Mix Cîroc, Don Julio & More ·
Genuine Bottles Guaranteed · Age-Verified Delivery · Order on WhatsApp Today · Blue Label Reward Offer ·
Johnnie Walker Deals Nigeria · Don Julio & Casamigos Offer · Stock Up for Christmas · While Stocks Last ·
Prices in Naira

Descriptions (≤90):
1. Spend ₦1,500,000 on Johnnie Walker, Cîroc, Don Julio & more. Get Blue Label 70cl free.
2. Mix any qualifying brands in one order. Genuine stock, age-verified delivery. 18+.
3. Claim on WhatsApp or order online. Limited time, while stocks last. T&Cs apply.
4. Corporate gifting or party stock-up? Hit ₦1.5M and we add a free Blue Label.

Pin nothing. No free-delivery line (FCT-only perk; this group is city-neutral).

## Caveats
- The flyer is not used in ads (Search is text-only; the "no AI-generated images" rule stands).
- ARCON pre-exposure vetting (checklist §D) applies to this promo creative too.
- Expect few conversions: the offer needs a ₦1.5M basket. Its real value is big corporate/party
  orders — count `whatsapp_click` from this page (placement `promo_blue_label`) as the lead signal.
