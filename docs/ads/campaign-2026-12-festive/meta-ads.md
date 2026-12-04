# Meta (Facebook / Instagram / WhatsApp) plan — Festive 2026

> **Budget update 2026-12-03 (₦200k/month total):** Meta gets ₦80k.
> Run **Campaign C (WhatsApp) at ₦50k** with two ad sets — "Gifting &
> corporate" and "Party stock-up" — and **Campaign B (retargeting) at ₦30k**
> once the pixel is live (until then that ₦30k goes to C). **Campaign A
> (prospecting Sales) is parked**: ₦80k can't give Meta's optimiser enough
> purchases to learn. Per-campaign figures below are the original ₦500k plan.

Inherits objective, budget and decision rules from [`README.md`](./README.md).
Eligibility checked 2026-12-03: Nigeria is **not** on Meta's prohibited list nor
its higher-age list, so alcohol ads are allowed with local-law compliance and
**18+ minimum targeting** (`transparency.meta.com/policies/ad-standards/restricted-goods-services/alcohol/`).
Nigerian law adds ARCON pre-vetting — see the launch checklist.

## Prerequisite: the pixel does not exist yet

- `SocialPixels.tsx` reads `NEXT_PUBLIC_META_PIXEL_ID`, which is **not set**, so no Meta pixel fires today.
- **Conflict to resolve before merging `feat/ads-measurement`:** commit `75b283da` on that branch *removes* the Meta/TikTok/Twitter pixels as dead code. If that branch merges as-is, the Meta Sales objective has nothing to optimise on. Either drop that commit or re-add the Meta pixel (consent-gated on **marketing** consent, same as click-id capture) with `PageView`, `ViewContent`, `AddToCart`, `InitiateCheckout`, `Purchase` (value + currency NGN + content_ids matching the feed ids).
- Add Conversions API (server-side `Purchase` from the order controller with `event_id` = order id for dedup) in a later pass; it recovers events lost to blockers and iOS.

## Campaign A — `dh-2612-meta-prospecting` · Sales objective · ₦110,000

- **Location:** Abuja + 25 km radius (people living in or recently in).
- **Age:** 25–55 (legal floor is 18; 25+ avoids under-age-looking audiences and fits premium spend). Gender: all.
- **Audience:** Advantage+ audience with suggestions: interests in wine, whisky, champagne, fine dining, gifting, event planning, luxury goods; exclude purchasers 180d.
- **Placements:** Advantage+ placements, but check Reels/Stories carry 9:16 creative.
- **Optimisation:** Purchase (switch to AddToCart only if <10 purchases/week after 7 days, then back).
- **Ad sets:** 2 — "Gifting" and "Party/celebration" — each with 3–4 creatives (one per angle in the copy file). Let Meta pick within an ad set; compare ad sets on CPA.

## Campaign B — `dh-2612-meta-retargeting` · Sales / Advantage+ catalogue · ₦60,000

- **Catalogue:** Meta Commerce Manager data feed pointed at the same Google Merchant XML (Meta accepts Google-format feeds); same 4-product exclusion.
- **Audiences:** viewed product / added to cart in 14d, not purchased; site visitors 30d; engaged IG/FB 60d.
- **Creative:** dynamic product ads with a frame overlay "Authenticity guaranteed · Delivered in Abuja"; carousel fallback.
- From January: add a **buyers** ad set (purchased 30–90d) promoting repeat orders and loyalty points.

## Campaign C — `dh-2612-meta-whatsapp` · Engagement → Messaging (WhatsApp) · ₦30,000

- For corporate gifts, hampers and party orders — buyers here want to talk before paying.
- Same geo; age 28–55; interests: business owners, HR/admin managers, event planning.
- Destination: the business WhatsApp number used by the admin WhatsApp-order flow (`/ecommerce/orders/whatsapp`). Pre-filled greeting: "Hi DrinksHarbour, I'd like help with festive gift orders."
- Measure: chats started, quotes sent, orders created from WhatsApp in the period. Staff must reply within 15 minutes during 9am–8pm or this budget is wasted.

## Lookalikes (Phase 3, January)

Once ≥100 purchasers with consent are in the customer list: 1% lookalike of purchasers (Nigeria, then filtered to Abuja by location) as a new prospecting ad set.

## Frequency and fatigue

Cap is not directly settable on Sales campaigns — watch frequency: refresh creative when 7-day frequency > 3.5 on prospecting or > 6 on retargeting.
