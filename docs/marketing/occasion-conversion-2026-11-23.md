# Occasion marketing, SEO and sales brief

Audience: adult beverage buyers, couples/planners, party hosts, gift buyers and
company buyers in Abuja and Nigeria. Use Agency Marketing, SEO, Sales and Frontend
workflows in the active session. Existing catalogue and human-reviewed request
service are the offer. No promotional discount, delivery promise or VIP entitlement
is introduced.

## Files and delivery plan

- `src/lib/occasionJourney.ts`: occasion-specific buying and form copy.
- `components/Occasions/planning/OccasionBuyingSteps.tsx`: reusable sales handoff.
- Existing hub, parent and subpage routes: mount relevant next steps; correct
  planning anchors; preserve every public URL and self canonical.
- `components/Occasions/corporate/CorporateShopping.tsx`: live approved offers,
  catalogue categories and enquiry CTA using existing public offer loader.
- Existing occasion request form: gift-specific date/requirements; remove irrelevant
  guest field for gifting. Recipient counts belong in requirements, not the existing
  server `guests` field. Preserve API, consent, idempotency and saved conversation.
- Existing commercial analytics: accepted-request event with occasion only, no PII.
- Relevant tests, sitemap dates, component README and memory/resume documents.

Write tests, observe failures, implement, run occasion/SEO regressions and type
checks, then inspect actual local routes at mobile and desktop widths.

## Search intent and primary action

| Route under /occasions | Buying intent | Next step |
| --- | --- | --- |
| hub | drinks by occasion in Nigeria | choose a storefront or send brief |
| weddings | wedding drinks in Abuja | shop or wedding brief |
| weddings/champagne | wedding champagne/toast bottles | wedding brief with toast count |
| weddings/traditional-engagement | traditional wedding drinks | wedding brief with ceremony/venue needs |
| house-parties | party drinks in Abuja | shop or party brief |
| house-parties/cocktails | cocktail party drinks | party brief with recipes/mixers |
| house-parties/birthday | birthday party drinks | party brief with date/guest preferences |
| gifting | drinks gifts in Abuja | shop or gift brief |
| gifting/hampers | drinks hampers in Nigeria | gift brief with contents/presentation |
| gifting/corporate-gifts | staff and multi-recipient gift orders | gift brief with recipient count/logistics |
| corporate | corporate event drinks in Nigeria | shop or corporate brief |
| corporate/client-gifts | client relationship gifts | corporate brief with approvals/invoice needs |
| corporate/end-of-year-events | company end-of-year party drinks | corporate brief with venue/attendance |

All topic pages should link to the correct parent form and relevant buying shelves.
Keep client procurement intent distinct from multi-recipient gifting logistics.
No new near-duplicate occasion URLs or seasonal doorway pages.

## Channels and measurement

Organic search leads to an occasion page, category/product browsing or a saved
staff enquiry. Shared links use unique page titles/descriptions and approved
parent imagery. No outbound campaign or external message is authorised.

OpenSEO Search Console baseline, web search, 2026-10-23 through 2026-11-19:
- Hub: 28 impressions, 1 click, average position 7.2.
- Weddings: 7 impressions, 1 click, average position 3.9.
- Corporate/end-of-year-events: 5 impressions, 0 clicks, average position 5.4.
- Other occasion URLs returned no rows in this filtered report; that does not prove
  they are unindexed. The sample is too small for conversion or ranking conclusions.

Primary event: `generate_lead`, `lead_type: occasion`, `occasion_type` from an
allowlist, emitted only after a valid accepted API receipt. WhatsApp clicks remain
intent events. Never send customer contact details, budgets, notes or reference IDs
to analytics. Review accepted enquiries and resulting paid orders with staff;
compare GSC impressions/clicks after deployment over a comparable 28-day window.

## Sales handoff

Ask purpose, required date/city, quantities or recipient count, preferences,
non-alcoholic choices and budget. Corporate buyers should add invoice/approval
requirements; gift buyers should add presentation/message needs without uploading
private recipient lists. Staff confirm available bottles, totals, substitutions,
packaging and delivery before payment. Keep response targets qualified and retain
18+ requirements. No enquiry reserves stock or creates credit terms.

## Index inspection baseline (23 November 2026)

Search Console's stored index snapshot, not a live crawl:

| Status | Routes under /occasions |
| --- | --- |
| Submitted and indexed | hub, weddings, corporate/end-of-year-events |
| Unknown to Google | corporate, weddings/traditional-engagement, corporate/client-gifts |
| Discovered, not indexed | house-parties, gifting, weddings/champagne, house-parties/cocktails, house-parties/birthday, gifting/hampers, gifting/corporate-gifts |

The indexed URLs' Google and declared canonicals agree. The last reported crawls
were 7–8 November; these results do not describe the new local implementation.
Preserve self canonicals, links and all 13 sitemap entries; lastmod is now the
actual content-change date. Reinspect after deployment rather than promise indexing.

SEO references: [Google SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
and [Schema.org CollectionPage](https://schema.org/CollectionPage).
The catalogue list now sits in `CollectionPage.mainEntity` as an `ItemList`.
No Product offers, ratings or prices are invented for guide structured data.
