---
name: global-positioning-and-pricing
description: 2026-12-18 brief — reposition arcetrix.com for businesses worldwide (not Nigeria-only) and publish two price books (International USD + Nigeria NGN).
type: task
status: implemented locally
---

# Global positioning and international pricing

**Owner request (2026-12-18):** improve Arcetrix SEO and rewrite the homepage and other
key pages to attract businesses worldwide — do not restrict the site to Nigeria — and set
pricing that is acceptable outside Nigeria.

## Positioning rules (copy)

- Arcetrix Core is **business management software for retailers, wholesalers, showrooms,
  bars and restaurants anywhere** — POS, inventory, invoicing, accounting, CRM, staff.
  Lead with outcomes, not geography. Never call Core beverage-only (`CLAUDE.md`).
- Nigeria is a *home market*, not the audience. Mention it only where a fact depends on it
  (naira billing, Kora checkout, NDPC in the privacy page, DrinksHarbour).
- **DrinksHarbour stays factual:** it is a beverage marketplace operating in Nigeria. Don't
  imply it ships or sells alcohol in other countries (owner pilot model: no cross-border
  alcohol). Its page may say other markets are planned only if no date is promised.
- Managed websites: Arcetrix designs and runs sites for businesses in any country, delivered
  remotely. No claims of local offices, certifications, customer counts, ratings, uptime
  figures or integrations that `src/content/core.ts` does not already state.
- Plain, confident English (international, not US/UK slang). Short sentences. Every claim
  must be traceable to `src/content/*.ts` or `context/*.md`.

## Pricing decision — two price books

Before: one naira price list, shown worldwide converted to USD at the live rate (₦15,000 ≈
$10/month). That reads as suspiciously cheap to overseas buyers and moves with the naira.

After:

| Book | Who sees it | Currency | Source file | How it is paid |
|---|---|---|---|---|
| **International** | Default for every visitor | USD list prices (fixed) | `src/content/international-pricing.ts` | Invoiced in USD by Arcetrix sales (contact flow). No online international checkout yet. |
| **Nigeria** | Visitors who pick Nigeria, or whose time zone is `Africa/Lagos` | NGN (unchanged) | `src/content/core.ts`, `src/content/website-pricing.ts` | Core billing (Korapay) and Kora website deposits, as today. |

The region switch is a client toggle (`?region=ng` / `international`, remembered in
`localStorage`), so pages stay prerendered and crawlers index the international prices.

### International list prices in USD, revised 19 December 2026

Core subscriptions cover a workspace up to the published limits. The five fixed plans
span US$19–US$199 per month. Custom quotes are excluded from both the visible range
and the structured offer data. Prepayment covers 1, 3, 6 or 12 months at the listed rate.

| Core plan | Monthly USD |
|---|---:|
| Starter | $19 |
| Growth | $39 |
| Pro | $79 |
| Enterprise | $139 |
| Venue | $199 |
| Custom | By quote |
| Extra shop | $19 |
| Extra warehouse | $29 |

| Managed website | Build | 50% deposit | Care per month | Care plus Starter per month |
|---|---:|---:|---:|---:|
| Brand Site | $990 | $495 | $69 | $88 |
| Showroom | $1,990 | $995 | $129 | $148 |
| Online Store | $3,490 | $1,745 | $219 | $238 |

The build balance is due before launch. Monthly care begins at launch. The pricing
page combines the selected workspace fee and care once. A business with an existing
workspace pays only the additional website costs. Estimates exclude taxes, add-ons
and third-party fees. The written scope governs any additional work.

#### Benchmark rationale

These are suggested launch prices for testing demand. Compare paid conversions,
support hours and delivery costs by market before treating them as sustainable.

- [Shopify POS](https://www.shopify.com/pos/pricing) lists US$39 per month for Basic
  and a separate POS Pro location charge. [Lightspeed Retail](https://www.lightspeedhq.com/pos/retail/pricing/)
  lists Basic at US$89 per month. Arcetrix Growth sits at the first reference point,
  with a lower entry point for a small shop and a higher ceiling for larger teams.
- [Tyler America](https://tyleramerica.com/services/web-design) lists a five-page
  build at US$850 and ecommerce from US$5,000. The Arcetrix store package limits the
  initial catalogue, pages and gateway count to control delivery costs.
- [WP Buffs](https://wpbuffs.com/plans/) lists US$89 per month for standard care.
  The Arcetrix entry package includes one hour of updates and requires Core.
  Platform, billing terms, geography and included services vary across these examples.

### What does not change

- Naira figures in `core.ts` / `website-pricing.ts` and `server/config/erm-plans.js` (what
  Core billing and Kora actually charge). Online deposit checkout remains Nigeria/NGN only.
- International buyers start via `/contact/?interest=…&region=international`.

## Work split

- Copy rewrite: agency-marketing (homepage, Core, solutions, websites, about, pricing copy).
- SEO: agency-seo (metadata, JSON-LD offers in USD, sitemap, OG, no Nigeria-only titles).
- Pricing data + region toggle: main session.

## Status

- [x] International price book + toggle implemented (2026-12-18)
- [x] Copy rewritten (2026-12-18, agency-marketing; typecheck NOT yet run, see below)
- [x] SEO pass (2026-12-18, agency-seo; typecheck, test:checkout and build pass — see below)
- [x] typecheck, tests, build, browser check (2026-12-18): typecheck 0 errors; test:checkout 10/10; build exit 0; site-smoke 27/27 against `next start`; browser (launch config `arcetrix-next`, port 4181) showed NGN auto-picked on an Africa/Lagos machine, switch → USD $19–$199 / $1,490–$3,990, both switches in sync, quote CTAs, homepage JSON-LD USD offers, no console errors. Removed unused `src/lib/fx.ts` + `src/lib/price.ts`.

### Open for the owner
- ~~Confirm the 14-day trial applies to international workspaces.~~ **Decided 2026-12-18 by the owner: yes, worldwide.** The trial FAQ answers on `/` and `/core/` now say "in any country".
- International payment: USD invoices are manual today. Pick a USD processor (e.g. Stripe/Paddle/Korapay USD) before scaling paid ads abroad.
- Organization JSON-LD still lists the Nigerian WhatsApp number; keep or add an international contact.
- Optional: a fifth "Bars & restaurants" solutions card (needs a grid layout change) for restaurant-POS search intent.
- After deploy: resubmit sitemap in Search Console/Bing; run Rich Results Test on `/` and `/core/`.

## Copy changes (agency-marketing)

2026-12-18. Visible copy, headings, FAQ text and meta text only; no layout, class names,
prices, limits or numeric data changed. Every new claim restates `src/content/*.ts`,
`context/*.md` or this brief (USD invoicing outside Nigeria, naira in Nigeria).

| File | New H1 | Meta title |
|---|---|---|
| `src/app/page.tsx` | Know your stock, sales and cash. In every shop. (kept; kicker + intro now carry "POS and inventory software" and retailers/wholesalers/showrooms/bars/restaurants) | POS, Inventory & Business Management Software \| Arcetrix |
| `src/app/core/page.tsx` via `src/content/offerings.ts` + `src/components/core/CoreHero.tsx` | POS, inventory and accounting in one workspace. | Arcetrix Core \| POS, Inventory & Business Management Software |
| `src/app/solutions/page.tsx` + `src/content/business-solutions.ts` | Business management software for how you sell | Retail, Wholesale & Showroom Management Software \| Arcetrix |
| `src/app/websites/page.tsx` + `src/content/offerings.ts` (websites) | Website design for growing businesses, connected to Core. | Website Design & Management for Small Business \| Arcetrix |
| `src/app/about/page.tsx` | We build the tools businesses use to run and sell. (kept) | About Arcetrix \| Business management software and websites |
| `src/app/contact/page.tsx` | What can we help you with? (kept) | Contact Arcetrix \| Core demos, website projects and support |
| `src/app/pricing/page.tsx` (hero only) | Simple pricing for POS, inventory and websites. | Pricing \| Arcetrix (unchanged, hero-only scope) |
| `src/app/drinksharbour/page.tsx` | DrinksHarbour (kept) | DrinksHarbour \| Arcetrix’s beverage marketplace in Nigeria |

Other copy:

- Homepage: price anchor now `formatUsdList(CORE_FROM_PRICE_USD)` (derived from the current price book),
  `getFx`/`price` removed; hero note links "Local pricing available in Nigeria." to
  `/pricing/?region=ng#core`; FAQ "What does it cost?" = USD invoicing + naira in Nigeria;
  "Does it work in my country, on my devices?" replaces the phone-only question; DrinksHarbour
  card/category and channel example marked Nigeria.
- `src/content/core.ts`: Online Channels + Connected channels mark DrinksHarbour as Nigeria;
  FAQ "How do I pay?" split USD invoice / naira Settings → Billing; new FAQs "Can I use Core
  outside Nigeria?" and "Does Core work for bars and restaurants?" (Venue plan facts);
  "How do I start if I sell outside beverage" → "How do I get started?"; plan-includes device line.
- Websites FAQ: new "Do you work with businesses outside Nigeria?" (remote delivery);
  "When do I pay?" now USD invoice outside Nigeria, naira checkout in Nigeria.
- DrinksHarbour FAQ: new "Is DrinksHarbour available outside Nigeria?" — "Not today", no date.

Left for the SEO pass / owner (not changed here):

- `src/app/page.tsx` still has OG `locale: "en_NG"`, JSON-LD `areaServed: "NG"`,
  `inLanguage: "en-NG"` and NGN `AggregateOffer` — SEO workstream (JSON-LD offers in USD).
- `/websites/` package cards still link "Review {name} deposit" to the NGN Kora `/checkout/`;
  overseas buyers should go to `/contact/?interest=websites&region=international` — needs the
  checkout/pricing owner to decide.
- No dedicated "Bars & restaurants" solution row: adding a fifth `BUSINESS_SOLUTIONS` entry
  changes the 2×2 card grids on `/` and `/solutions/` (layout), so it is only covered in copy
  and the new Core FAQ.

## SEO changes (agency-seo)

2026-12-18. Metadata, structured data and sitemap only; no visible copy, prices, region
toggle, pricing components or checkout changed.

**Shared helper — `src/lib/seo.ts`.** Next merges metadata shallowly (a page `openGraph`
replaces the layout's), so every public page calls `pageMetadata({ title, description, path })`,
which emits an absolute title, description, canonical (`alternates.canonical`), Open Graph
(`url`, title, description, default image) and a `summary_large_image` Twitter card. Same file
holds the JSON-LD builders: `organizationJsonLd()`, `coreSoftwareJsonLd()`, `faqJsonLd()`,
`jsonLdHtml()` (escapes `<`).

**Global, not Nigeria-only.** Homepage OG `locale: en_NG` removed (no locale), WebSite
`inLanguage` is `en`, Organization `contactPoint` has no `areaServed`. No hreflang: there are no
per-country URLs (the region switch is a client toggle on the same URL).

**JSON-LD by route**

| Route | Types | Source |
|---|---|---|
| every page (root layout) | Organization (`logo` = `/icon.svg`, the only logo file; `contact@arcetrix.com`; sales ContactPoint) + WebSite | `site-chrome` constants |
| `/` | SoftwareApplication + FAQPage | `coreSoftwareJsonLd()`; FAQ = visible "Before you book" list |
| `/core/` | SoftwareApplication + FAQPage | same builder; FAQ = `CORE_FAQS` (rendered by `CoreFaq`) |
| `/websites/` | FAQPage | the page's visible `faq` array |
| `/drinksharbour/` | FAQPage | the page's visible `faqItems` |

SoftwareApplication offers: `AggregateOffer` USD $19–$199 (5 offers from `CORE_PRICES_USD`,
Custom/`null` skipped) plus a second `AggregateOffer` NGN from `CORE_PLANS.priceMonthly` with
`eligibleRegion` Country `NG`. Each offer has a monthly `UnitPriceSpecification`. No ratings,
reviews or trial offer. Note: Google limits FAQ rich results to a few site types, so FAQPage
mainly helps Bing and AI answers — do not expect FAQ snippets in Google.

**Titles / descriptions** (built HTML, all unique; titles <= 60 chars, descriptions 124–158):

- `/pricing/` — "POS and Inventory Software Pricing | Arcetrix"; description built with
  `formatUsdList(CORE_FROM_PRICE_USD)` ("from US$19/month") and mentions naira prices for Nigeria.
- `/core/` — `offerings.ts` core `metaTitle` shortened to "Arcetrix Core | POS, Inventory &
  Business Software" (was 62 chars); `metaDescription` trimmed.
- `/core/apps/` — "All Arcetrix Core Apps: POS, Inventory, Accounting & HR".
- `/core/features/[group]/` — `{group.title} | Arcetrix Core` + `{intro} Part of Arcetrix Core: …`.
- `/`, `/solutions/`, `/websites/`, `/about/`, `/drinksharbour/`, `/support/`, `/privacy/`,
  `/terms/`, `/payments-policy/` — over-long or short descriptions trimmed/extended; titles kept.
- Root layout: default title + global description (152 chars) + default OG/Twitter image.

**Title template: deliberately not added.** `/checkout/` and `/checkout/return/` (out of scope)
already end in "| Arcetrix"; a `%s | Arcetrix` template would double them. All public pages set
full titles through `pageMetadata()`, so a template would add nothing. If the checkout titles are
ever shortened, add `title: { default, template: "%s | Arcetrix" }` in `layout.tsx`.

**Sitemap** — `src/app/sitemap.ts`: all 17 indexable routes (unchanged list, verified against
the build route table; checkout stays out), each with `lastModified` 2026-12-18,
`changeFrequency` and priority (home 1.0; Core, pricing 0.9; apps, solutions, websites 0.8;
features 0.7; DrinksHarbour, contact 0.6; about 0.5; support 0.4; policies 0.2). Bump
`LAST_CONTENT_UPDATE` when copy changes. `robots.ts` unchanged (correct).

Open for owner: run the Rich Results Test / Schema validator on the deployed `/` and `/core/`;
resubmit the sitemap in Search Console after deploy.

## IP-country detection (2026-12-19, owner request)

`src/proxy.ts` (Next 16 "proxy", formerly middleware) copies Vercel's `x-vercel-ip-country` into a 1-day `arcetrix-country` cookie (two-letter code only, no IP; pages only, skips `_next`, `api`, files). The boot script in `src/components/region/region.ts` now prefers that cookie over the time zone, so Cameroon/Benin visitors (who share Africa/Lagos time) get USD and Nigerians abroad on Nigerian IPs get NGN. A `?region=` link and the visitor's own switch choice still win. Storage/cookie access is fail-safe (works with localStorage blocked).

Verified: `tests/region-boot.test.mjs` (precedence incl. Cameroon case) — test:checkout 17/17; build exit 0 with pages still static (○); `next start` + faked header: NG/GB set cookie, none for repeat cookie, no header, sitemap.xml or junk values; site-smoke 28/28; browser on this Africa/Lagos Mac: cookie GB → international, NG → naira, no console errors. **Real detection only happens on Vercel** — check once after deploy (e.g. a VPN or a phone on a non-Nigerian network).
