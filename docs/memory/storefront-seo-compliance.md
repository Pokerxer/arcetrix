# Storefront SEO and compliance evidence

2026-11-21. Marketplace sitemap brand pagination and privacy notice language were corrected locally. See the [storefront review](../seo/storefront-review-2026-11-21.md) for verification and the remaining operational evidence. SiteGuru connector access for this plan was denied during the review.

Shop SEO follow-up. Numbered shop pages use clean canonical URLs derived from
the first-page canonical. Share metadata agrees with the numbered URL and title.
Confirmed out-of-range pages use noindex and no longer emit an invalid previous
page link. The unpaginated sale filter continues to point to /deals. A failed
request or missing pagination data preserves the existing indexing directive.
80 focused tests passed. Platform type checking reported two existing errors in
the unrelated popup banner test. The changes are local.

Cookie consent follow-up. Optional storefront SDKs now mount only with a
matching saved choice. The Cookie Policy can reopen preferences, and withdrawal
triggers a reload to discard vendor runtimes. First-party visitor analytics and
purchase conversion respect analytics consent. The detailed review records how
to verify real provider requests on a deployed preview.

2026-11-22 privacy notice follow-up. The public notice now reflects the NDP Act
framework and current storefront features. The existing legal identity and
privacy address still require business confirmation. See the storefront review
for processor, retention, request-handling, and breach-response evidence.

2026-11-22 additional product SEO pass. Added buying guidance to 100 public
catalogue products, bringing coverage to 153 product pages plus eight
category guides. The focused 84-test run checked rendered notes, links and
canonical paths. The patch is local and Search Console metrics are unavailable
under the current connector plan. See docs/seo/storefront-review-2026-11-21.md.

2026-11-22 further SEO pass. Added 200 verified public catalogue routes with
visible buying guidance and category links, bringing the total to 353 product
pages and eight category guides. See docs/seo/storefront-review-2026-11-21.md.

2026-11-23 category SEO. The 19 public directory gaps were World Whisky, Rye
Whiskey, Port Wine, Fortified Wine, Bitters, Glassware, Decanters & Carafes,
Beauty & Grooming, Cocktail Mixers, Gift Sets & Hampers, Non-Alcoholic
Alternatives, Snacks & Treats, Drinkware & Flasks, Home & Living, Tea, Water,
Bar Tools & Equipment, Cocktail & Serving Accessories, and Functional Drinks.
Soju received the same tailored copy and continues to use its existing stock
check. The copy lives in `client/apps/platform/src/lib/additionalCategoryBuyingGuides.ts`.
Canonical shop routes and category detail pages use the shared guide registry.
The sitemap uses confirmed sellable counts for new beverage and related
accessory entries. Beauty & Grooming and Home & Living received on-page
updates only. Existing subcategory guides are preserved.

2026-11-23 subcategory SEO. The same-day public sitemap snapshot contained
236 unique category/subcategory pairs. The guide registry now covers all
236, up from 126, using 110 additions across the wine, spirits and pantry
subcategory guide modules in platform `src/lib`. Entries match both the
parent and child slug. Existing canonical and stock/visibility behaviour
continues to come from the category and shop routes. The snapshot was
available locally and a fresh network read was unavailable in the workspace.
The 83 focused SEO tests passed. Changes are local.

2026-11-23 public landing pages. New Arrivals has a crawlable page, current
arrival feed and redirect from the legacy marketplace shop tag. The sitemap
includes /new-arrivals, /venues and /erm and omits /vendors/register/apply.
The Blog and Venues indexes have scoped search metadata. Venue location
and menu metadata resolve from public venue records. Catalogue, Deals,
Vendors, Vendor Registration and ERM have updated snippets or social
previews. Production verification is pending deployment.
