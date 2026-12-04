# /promotions — storefront promotions

Built 2026-12-04; SEO fields and live-only filter added the same day. Uncommitted at time of writing.

| Route | File | What it shows |
|---|---|---|
| `/promotions` | `page.tsx` | Grid of every active banner with **type `promotional`**, across all placements. |
| `/promotions/[slug]` | `[slug]/page.tsx` | One banner by `slug`: full image, title, subtitle, description, schedule, CTA to `ctaLink`. |
| `/promotions/blue-label-reward` | `blue-label-reward/page.tsx` | Hand-written ad landing page. Static, so it wins over `[slug]`. Do not fold it into the dynamic route: Google Ads needs the offer terms on the page. |

## Data (public feed; no new public endpoint)

`promotions-data.ts` calls the existing public feed
`GET /api/banners/placement/:placement?type=promotional&limit=100` once per
placement (list mirrors `server/models/Banner.js`), merges, dedupes by `_id`,
and sorts by `priorityWeight` desc, then `displayOrder`. Tenant context is the
same as other server banner fetches (`bannerUpstreamHeaders`). There is no
public list-all or by-slug endpoint. If you add one, replace `getPromotionFeed`.

- **Live only:** `isPromotionLive` drops anything switched off, not `active` (or `scheduled`
  with a passed start), or outside its start/end dates. The feed alone ignores the dates
  when `isScheduled` is off, so an ended promotion would otherwise keep its page.
- **Grid:** a failed placement drops to whatever did load (or the empty state). Never a 500.
- **Detail:** returns 404 **only** when every placement answered and none has the slug.
  If any placement failed or timed out it throws (500, retryable). Before that rule,
  a slow dev API made real promotions 404 at random.

## Page copy and SEO (admin → Banners → edit → "Promotion page & SEO")

Shown only for type `promotional`. Fields on the Banner model:

| Field | Used for | Fallback |
|---|---|---|
| `pageTitle` (≤100) | H1, card title, breadcrumb | `title` → image alt → link-derived label |
| `pageDescription` (≤1000) | Body copy | `description` |
| `seoTitle` (≤60, aim ≤45) | `<title>` + `" \| DrinksHarbour"` | page headline |
| `seoDescription` (≤160) | Meta description, card teaser | page/body copy clipped to 160 |
| `seoKeywords` (≤10) | `<meta keywords>` | none |

These are deliberately **not** `title`/`subtitle`/`description`. The site's banner
components overlay those on the image, and most promotions are image-only artwork.

**Generate with AI:** `POST /api/banner-ai/promotion-seo` (server
`banner-gemini.controller.js` → `generatePromotionSeo`) sends the banner image to Claude
Haiku with vision and fills all five fields. The prompt is `buildPromotionSeoPrompt`, and
`sanitizePromotionSeo` clamps the output and strips a duplicate "| DrinksHarbour". Both live
in `server/services/banner.helpers.js`. The prompt forbids inventing prices, dates or terms.

**Also on every detail page:** the banner image is the og:image and twitter image, with
WebPage + BreadcrumbList JSON-LD. The grid gets CollectionPage JSON-LD. `/promotions`
and every live promotion are in `sitemap.ts`.

## Detail page layout

Hero: the banner artwork, which is clickable to `ctaLink`, sits beside the offer. On top is an
eyebrow from `promotionEyebrow`. Then the H1 (`pageTitle`), the body (`pageDescription`), the
dates when set, and the CTA. Under the hero is a trust strip (genuine bottles / Abuja delivery /
18+), then "More promotions" with up to 3 other live ones. With no `ctaText`, the button reads
from the link via `promotionCtaText`: `/brands/x` → "Shop X", `/product/…` → "View the bottle",
a search link → "Shop qualifying bottles".

## Links and tracking

The CTA and the image (when `imageClickable !== false` and `ctaLink` is set) use
`BannerClickArea` from `components/Banner/banner-link.tsx`. It fires
`POST /api/banners/:id/click` and opens `linkType === 'external'` in a new tab.
`isImageClickable` lives in a `'use client'` file, so it can't be called from these
server pages. `promotionIsClickable` is a copy of it. Keep the two in step.

## Labels

Most banners are image-only (empty `title`). `promotionLabel` falls back to
`image.alt`, then a name built from `ctaLink` (`/brands/x` → "X offer",
`/product/x` → "X"), then "DrinksHarbour offer". Banners whose link is a search
URL all read "DrinksHarbour offer". Fix: set a Page headline in admin (not the title, which overlays the banner).

## Tests

`pnpm --dir client/apps/platform test:banner` (includes `promotions-data.test.ts`) and
`cd server && node --test __tests__/banner.helpers.test.js __tests__/banner.ownership.test.js`.

## Verified (2026-12-04, local dev :3002 → API :5001)

8 promotional banners render with images. A card opens `/promotions/<slug>`.
The CTA navigated to the banner's `ctaLink` and the beacon returned
`POST /api/banners/6b084b8c4be9da31480ba450/click → 200`. An unknown slug
returns 404 with `noindex`. `tsc --noEmit` shows 0 errors.

SEO pass (same day): a real Haiku call on the Blue Label popup image returned the correct
offer (₦1.5M, all 8 brands) plus SEO. Live pages show the banner as og:image, emit JSON-LD,
and appear in the sitemap. The admin section renders. **End to end, verified on a draft test banner:** as
super_admin, clicking "Generate with AI" in the edit form filled all five fields from the image.
"Update Banner" saved them. Read back from the API, `title` was still empty and the status still
draft. The draft returned 404 on the storefront and was missing from the grid. The test banner
was then deleted. The local API uses the live database, so always test on a draft.

Live data (2026-12-04): SEO and page copy were generated and saved on all 8 live promotional
banners, writing only the five page/SEO fields. Their title, image, link and status were checked
unchanged afterwards. The Drumshanbo headline came back with "| DrinksHarbour" and was fixed by
hand. The sanitizer now strips that suffix from `pageTitle` too.
