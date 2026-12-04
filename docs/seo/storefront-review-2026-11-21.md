# DrinksHarbour storefront review

Reviewed 21 November 2026, Africa/Lagos. Scope is the Nigerian public marketplace on www.drinksharbour.com, the related repository routes, and the points where tenant storefronts or ERM affect privacy responsibilities. The review did not assess a UK launch.

## Search visibility

| Finding | Evidence and disposition |
| --- | --- |
| Brand sitemap capped at the first 200 API results | The route fetched page one and ignored the API's next-page field. The local fix follows pagination, deduplicates slugs, and retains the sellability filter and real modification dates. The regression test uses an eligible brand and an ineligible brand on the second page. |
| Shop and categories have distinct public search titles and crawlable landing content | Sampled [shop](https://www.drinksharbour.com/shop) and [categories](https://www.drinksharbour.com/categories). The [Glenfiddich brand page](https://www.drinksharbour.com/brands/glenfiddich) sample was older, so it is evidence of page availability and content, rather than a current metadata baseline. |
| Live XML, rendered canonicals, and search performance remain unverified | The public text retrieval could not fetch robots.txt or sitemap.xml and shell DNS was unavailable. SiteGuru rejected connector access for the current plan. No current clicks, rankings, coverage, or page-level structured-data validation were retrieved. After deployment, fetch the live sitemap, spot-check later eligible brand URLs and canonicals, and check sitemap processing and representative URLs in Search Console. |

Google's canonical URL and sitemap guidance is in its [ecommerce URL documentation](https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites).

## Nigerian storefront compliance evidence

| Area | Observed evidence | Owner and evidence still needed |
| --- | --- | --- |
| Privacy notice and consent | The public notice made an overall compliance claim and its introduction implied that browsing meant agreement to processing. Removed both formulations locally. Section 27 of the NDP Act addresses disclosure before direct collection. GAID Articles 17–18 address consent and processing that requires it. | Privacy or legal owner to confirm the exact registered entity for the name published in the notice, the live privacy mailbox and response process, lawful bases, retention in practice, and controller and processor responsibilities for each marketplace and ERM flow. Confirm NDPC classification and registration or filing evidence before making any compliance claim. |
| Cookie controls and third-party scripts | The public cookie policy is accessible. Source code defaults Google consent signals to denied and can load Google scripts before a choice. Source inspection establishes configuration and script loading. Browser requests and storage effects are still unverified. | Engineering and privacy owners to record fresh-browser traces before a choice, after refusal, after acceptance, and after withdrawal. Compare actual network and storage behavior with the cookie notice and the approved treatment of each vendor. |
| Alcohol age checks and delivery | The terms publish an 18+ purchase rule. The shipping page says valid ID is required on alcohol delivery. The code examined includes browser-stored age self-attestation and an order field read from the request. These do not establish that a courier checks ID. | Operations and legal owners to confirm applicable licensing by seller, premises, and delivery jurisdiction. Engineering and operations to verify checkout and courier refusal procedures, including how failed checks are recorded across tenant fulfillment. |
| Prices, taxes, returns, and refunds | The terms refer to price components at checkout and link to a returns policy that publishes a 7-day window and refund timing. FCCPC guidance addresses price disclosure, applicable taxes in transaction records, and return rights. | Operations and finance to compare a sample checkout, paid total, receipt or reprint, and fulfillment refund against the published terms and statutory rights. Include POS tax itemization when reviewing tenant records. |
| Promotions | The review established the consumer authority's standard for accurate marketing. No particular campaign or ad approval was assessed. | Marketing and legal owners to keep approved offer terms, eligibility, and applicable advertising review or approval evidence with each alcohol promotion. |

Sources reviewed: [Nigeria Data Protection Act 2023](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf), [NDPC GAID 2025](https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf), [NDPC registration guidance](https://ndpc.gov.ng/wp-content/uploads/2026/01/NDP-ACT-GAID-2025-MARCH-20-1.pdf), [FCCPC consumer rights](https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/), [terms](https://www.drinksharbour.com/terms), [privacy notice](https://www.drinksharbour.com/privacy-policy), [cookie policy](https://www.drinksharbour.com/cookie-policy), [shipping](https://www.drinksharbour.com/shipping-info), and [returns](https://www.drinksharbour.com/returns).

## Verification

The five focused platform SEO test files passed with 59 tests. The new sitemap case failed against the old implementation because only page one was requested, and passed after the fix. The privacy text change was reviewed in the source diff. Both changes are local and await deployment.

## Cookie consent follow-up

The public storefront now gates Google Analytics, Vercel Analytics, and Speed
Insights on analytics consent. Google AdSense, ad slots, and configured social
pixels require marketing consent. The first-party page-view, duration, and
purchase-conversion paths respect the analytics choice. The Cookie Policy has a
preferences control that reopens the saved choices. Withdrawing analytics or
marketing reloads the page so that already-loaded third-party scripts are
absent from the new document. The page reports storage errors if it cannot save
a preference. The two policy pages describe the control and avoid asserting a
fixed duration for provider-dependent cookies.

Verification covered server markup, unknown and rejected consent, separate
analytics and marketing choices, a saved preference reopening, withdrawal,
the analytics beacon, malformed records and cross-tab changes. SDK components
were stubbed to verify when the application mounts them. Real provider requests,
cookies, and behaviour remain to be checked on a deployed storefront with
the relevant provider IDs configured. Verify that a fresh visit and a refusal
produce no optional tracker requests. Repeat with each category and again
after withdrawal. The review did not change aggregate first-party banner counts
or transactional processing.

Implementation reference: [Google consent modes](https://developers.google.com/tag-platform/security/concepts/consent-mode).

## Privacy notice follow-up, 22 November 2026

The revised `/privacy-policy` describes the platform, merchant and processor roles,
ties processing purposes to lawful bases, and shows how a person can exercise
rights and complain to the NDPC. It explains that Anthropic may receive chatbot
inputs, separates optional analytics and marketing from order operations, and
removes unevidenced deletion, anonymisation, security and appointment claims.
The visible date and structured-data date match.

| Review item | Evidence | Open evidence and owner |
| --- | --- | --- |
| Controller details (NDP Act section 27) | The notice and terms already identify DrinksHarbour Technologies Ltd and Abuja. The notice keeps that existing identity and publishes the privacy contact. | Business owner to verify the exact legal name and place of business against registration records, confirm that the privacy mailbox is monitored, and confirm any representative or DPO appointment that applies. |
| Transparency and rights (sections 25–27, 34–38 and 46, GAID Articles 18, 19 and 27) | The notice names the mailbox, explains verification and applicable deadlines, links to the NDPC and cookie settings, and explains human review for applicable automated decisions. | Privacy owner to test the mailbox, establish request logging and identity verification, and confirm how requests for merchant-held records are routed. Check where the notice is shown at the point of collection. |
| Recipients and transfers (sections 27 and 41–43) | The chatbot service sends inputs to Anthropic. The prior storefront changes gate Google, Vercel, advertising and social measurement on the relevant choice. The revised notice describes categories of recipients and the framework for cross-border transfers. | Privacy and engineering owners to confirm the actual provider list, data locations, recipient roles, contracts and recorded transfer basis. Review the applicable DPIA and NDPC registration or filing obligations separately. |
| Retention (sections 24 and 27) | The database model configures privileged audit logs to expire after approximately seven years. The notice uses retention criteria where exact periods are unverified. | Finance and privacy owners to confirm class-by-class periods and actual deletion, backlog and backup practices before publishing specific periods. |
| Breach notification (section 40) | Notice wording distinguishes notifying the NDPC within 72 hours at the risk threshold, immediate communication at high risk, and notifying a merchant controller as applicable. | Privacy and engineering owners to validate incident ownership, time of awareness, notification routing and records. |

Sources: [Nigeria Data Protection Act 2023](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf), [NDPC General Application and Implementation Directive](https://ndpc.gov.ng/wp-content/uploads/2025/03/NDP-ACT-GAID-2025-MARCH-20TH.pdf).

The new render test verifies the rights sections, complaint and preference
links, processor disclosure, breach wording, and matching dates. The changes
are local and await deployment.

## Search Console ranking follow-up, 22 November 2026

Windsor.ai lists the connected URL-prefix property
`https://www.drinksharbour.com/`. It paused Search Console reads because five
accounts are connected on a plan allowing one. SiteGuru also denied connector
access. No new Search Console performance or index coverage data was returned.

The fallback was the repository's [Search Console baseline](growth-2026-10/baseline.md)
for 16 September–15 October 2026. The query “asconi agor” returned 653
impressions, two clicks and an average position of 9.7. Three related rows for
Agor and Old Smuggler showed further demand, including 382 impressions and zero
clicks at 7.9 for “old smuggler blended scotch whisky.” These results reflect
the historical window.

The main Scotch and red-wine shop pages now link directly to the two public
product routes. The red-wine buying guide explains how to compare sweet and dry
styles and buy the correct bottle size. Tests verified the server-rendered links,
canonical URLs and absence of guide links on later listing pages. The targeted
SEO and shop suites passed with 82 tests. The changes remain local.

For the next data-based pass, obtain a current Search Console Performance export
with Queries and Pages for Search type Web. Use the same time window and search
market when comparing performance, and use page-filtered query exports to
validate the two priority query-to-page pairs.

## 21-page SEO expansion

The November 22 follow-up adds unique visible answers and category links to
13 product pages and expands the buying guidance on eight canonical shop
categories. The Scotch and red wine categories gained additional comparison
links beyond the two original product links. The categories continue to use
catalogue metadata overrides where set. No product stock, current pricing or
packaging claims were added to editorial copy.

| Page type | URLs covered |
| --- | --- |
| Product pages with historical Search Console query evidence | /product/asconi-agor-sweet-red-wine, /product/old-smuggler-blended-scotch-whisky, /product/swartland-serengeti-sweet-white, /product/bold-98-irish-whiskey, /product/martell-chanteloup-xxo, /product/aman-tequila-reposado |
| Additional products checked against public catalogue pages | /product/the-macallan-whisky-15-years-double-cask, /product/glenfiddich-18-years-old, /product/four-cousins-sweet-red, /product/four-cousins-sweet-white, /product/santa-rita-120-reserva-especial-chardonnay, /product/veuve-clicquot-brut-champagne, /product/johnnie-walker-red-label |
| Canonical category pages | /shop?category=scotch, /shop?category=red-wine, /shop?category=white-wine, /shop?category=sparkling-wine, /shop?category=champagne, /shop?category=tequila, /shop?category=brandy, /shop?category=wine |

Fresh Google Search Console access remains blocked by the connector's plan cap.
Public retrieval used a mix of recent and older snapshots. Paths that did not
return usable evidence were left out of the product list. The focused SEO and
shop verification passed with 84 tests, including rendered output for all 21
routes. The changes are local. Search Console ranking changes have not been
measured.


## Additional 40 product pages

Added a unique buying question and answer and a relevant category link on each
of 40 additional marketplace product routes. The notes use the expression,
style, vintage or other stable facts public on the catalogue. They refer to the
seller offer for current sizes, prices and packaging. The product canonical
URLs and tenant storefront behaviour were checked through the existing route
logic. Public product evidence was available for all 40 selected routes.
Windsor.ai still paused the fresh Search Console read.

| Category link | Product routes |
| --- | --- |
| red-wine | [13-secrets-tempranillo-rioja](https://www.drinksharbour.com/product/13-secrets-tempranillo-rioja), [19-crimes-the-banished](https://www.drinksharbour.com/product/19-crimes-the-banished), [19-crimes-the-uprising-red](https://www.drinksharbour.com/product/19-crimes-the-uprising-red), [1979-raices-argentinas-sweet-red-blend](https://www.drinksharbour.com/product/1979-raices-argentinas-sweet-red-blend), [antinori-tignanello-toscana-igt-red-wine](https://www.drinksharbour.com/product/antinori-tignanello-toscana-igt-red-wine), [apothic-red-winemaker-s-blend](https://www.drinksharbour.com/product/apothic-red-winemaker-s-blend) |
| tequila | [818-eight-reserve-anejo-tequila](https://www.drinksharbour.com/product/818-eight-reserve-anejo-tequila), [818-tequila-a-ejo](https://www.drinksharbour.com/product/818-tequila-a-ejo), [818-tequila-blanco](https://www.drinksharbour.com/product/818-tequila-blanco), [818-tequila-reposado](https://www.drinksharbour.com/product/818-tequila-reposado), [aman-tequila-blanco](https://www.drinksharbour.com/product/aman-tequila-blanco), [aman-tequila-rosa-blanco](https://www.drinksharbour.com/product/aman-tequila-rosa-blanco), [jose-cuervo-especial-reposado-tequila](https://www.drinksharbour.com/product/jose-cuervo-especial-reposado-tequila) |
| scotch | [aberfeldy-21-years-old-highland-single-malt-scotch-whisky](https://www.drinksharbour.com/product/aberfeldy-21-years-old-highland-single-malt-scotch-whisky), [aberfeldy-23-years-double-cask](https://www.drinksharbour.com/product/aberfeldy-23-years-double-cask), [ardbeg-25-years](https://www.drinksharbour.com/product/ardbeg-25-years), [ardbeg-heavy-vapours](https://www.drinksharbour.com/product/ardbeg-heavy-vapours), [ardbeg-wee-beastie-5-years](https://www.drinksharbour.com/product/ardbeg-wee-beastie-5-years), [johnnie-walker-black-label-12-years-old-blended-scotch-whisky](https://www.drinksharbour.com/product/johnnie-walker-black-label-12-years-old-blended-scotch-whisky), [johnnie-walker-green-label-15-years-old-blended-malt-scotch-whisky](https://www.drinksharbour.com/product/johnnie-walker-green-label-15-years-old-blended-malt-scotch-whisky), [lagavulin-16-year-old-43](https://www.drinksharbour.com/product/lagavulin-16-year-old-43) |
| vodka | [absolut-mandrin-flavoured-vodka](https://www.drinksharbour.com/product/absolut-mandrin-flavoured-vodka), [absolut-original-vodka](https://www.drinksharbour.com/product/absolut-original-vodka), [absolut-raspberry](https://www.drinksharbour.com/product/absolut-raspberry), [absolut-vanilia-flavoured-vodka](https://www.drinksharbour.com/product/absolut-vanilia-flavoured-vodka) |
| japanese-whisky | [akashi-blended-whisky-sherry-cask-finish](https://www.drinksharbour.com/product/akashi-blended-whisky-sherry-cask-finish) |
| liqueur | [amaro-montenegro-italian-herbal-liqueur](https://www.drinksharbour.com/product/amaro-montenegro-italian-herbal-liqueur) |
| sparkling-wine | [andre-brut-california-sparkling-wine](https://www.drinksharbour.com/product/andre-brut-california-sparkling-wine) |
| rum | [angostura-1824-premium-aged-rum-12-years](https://www.drinksharbour.com/product/angostura-1824-premium-aged-rum-12-years), [appleton-estate-8-year-old-reserve-jamaica-rum](https://www.drinksharbour.com/product/appleton-estate-8-year-old-reserve-jamaica-rum) |
| champagne | [armand-de-brignac-ace-of-spades-brut-gold-champagne](https://www.drinksharbour.com/product/armand-de-brignac-ace-of-spades-brut-gold-champagne), [armand-de-brignac-ace-of-spades-brut-ros-champagne](https://www.drinksharbour.com/product/armand-de-brignac-ace-of-spades-brut-ros-champagne), [laurent-perrier-cuvee-rose](https://www.drinksharbour.com/product/laurent-perrier-cuvee-rose), [louis-roederer-collection-brut-champagne](https://www.drinksharbour.com/product/louis-roederer-collection-brut-champagne), [louis-roederer-cristal-brut-champagne](https://www.drinksharbour.com/product/louis-roederer-cristal-brut-champagne) |
| irish-whiskey | [jameson-black-barrel-reserve-series-irish-whiskey](https://www.drinksharbour.com/product/jameson-black-barrel-reserve-series-irish-whiskey) |
| whisky | [kavalan-concertmaster-port-cask-finish](https://www.drinksharbour.com/product/kavalan-concertmaster-port-cask-finish) |
| wine | [kopke-20-years-old-port-wine](https://www.drinksharbour.com/product/kopke-20-years-old-port-wine) |
| white-wine | [kwv-classic-collection-moscato-white-wine](https://www.drinksharbour.com/product/kwv-classic-collection-moscato-white-wine), [kwv-classic-collection-sauvignon-blanc-white-wine](https://www.drinksharbour.com/product/kwv-classic-collection-sauvignon-blanc-white-wine) |

The cumulative scope is 61 distinct routes, covering 53 product pages and
eight category pages. The focused SEO tests passed (84), including the visible
buying note, relevant category link and product canonical for all 53 products.
The code changes are local and no ranking uplift has been measured.

## Additional 100 product pages, 22 November 2026

Selected 100 distinct routes from the [live A–Z catalogue](https://www.drinksharbour.com/catalogue),
which exposed 919 product links during this pass. Each route now has a visible,
product-specific buying question and answer with a link to its shop category.
The new catalogue entries are listed by exact URL slug in
[spirits](../../client/apps/platform/src/lib/productBuyingNotesSpirits.ts) and
[wines and Scotch](../../client/apps/platform/src/lib/productBuyingNotesWines.ts).

| Category | Added routes |
| --- | ---: |
| Tequila | 25 |
| Red wine | 18 |
| Champagne | 16 |
| Irish whiskey | 11 |
| White wine | 8 |
| Brandy and Cognac | 7 |
| Whisky | 6 |
| Scotch | 3 |
| Sparkling wine | 3 |
| Japanese whisky | 2 |
| Rum | 1 |
| Total | 100 |

The focused SEO suites passed all 84 tests. The product-route test checks 153
different slugs, 153 distinct questions and answers, the canonical path, and
the category link in server-rendered HTML. Eight category guides are covered
separately, for 161 routes across the successive buying-guidance batches.

Windsor.ai confirmed that the Search Console URL-prefix property is connected.
The 28-day product performance pull remained paused because the plan permits
one connected account and five are connected. SiteGuru's plan excluded its
integration, and direct Search Console access could not be verified from the
browser. Selection therefore used the public catalogue. This batch is local.
Deployment, Google indexing, and ranking impact remain unverified.

## Additional 200 product pages, 22 November 2026

Added product-specific buying guidance and shop category links to 200 further
product pages. The selection was checked against the actual product links on the
[public catalogue](https://www.drinksharbour.com/catalogue). The new routes and
their copy are listed in the [Scotch](../../client/apps/platform/src/lib/catalogueScotchBuyingNotes.ts),
[red and white wine](../../client/apps/platform/src/lib/catalogueWineBuyingNotes.ts),
and [other beverages](../../client/apps/platform/src/lib/catalogueOtherBuyingNotes.ts)
files.

| Category | Added routes |
| --- | ---: |
| Scotch whisky | 88 |
| Red wine | 33 |
| White wine | 27 |
| Champagne | 8 |
| Gin | 8 |
| Irish whiskey | 8 |
| Tequila | 8 |
| Sparkling wine | 6 |
| Rum | 5 |
| Vodka | 5 |
| Brandy and Cognac | 4 |
| Total | 200 |

Cumulative coverage is 353 product pages and eight category guides. The focused
SEO suites verify distinct questions and answers, category links and canonical
paths in rendered product pages using mocked catalogue API responses. The latest
Search Console read remained paused at the connector's plan account limit.
Changes are local. Production rendering, Google indexing and ranking impact
remain unverified.

## Additional 400 product pages, 22 November 2026

Added 400 further marketplace buying notes. The selection covers 16 beverage
categories and excludes the 353 prior product routes and two apparent alternate
listings of already covered expressions. The source inventory matched all 919
exact product hrefs in the live [Drinks A–Z catalogue](https://www.drinksharbour.com/catalogue),
including listings with numeric slug suffixes. All 400 new URLs and their
comparison destinations were checked against that inventory.

The notes use catalogue label facts such as vintage, grape, appellation, pack
format, flavour, cask and edition. They link to the relevant shop category,
and 278 also link to an actual product comparison. See the checked-in
[wine notes](../../client/apps/platform/src/lib/catalogueExpansionWines.ts),
[spirit notes](../../client/apps/platform/src/lib/catalogueExpansionSpirits.ts)
and [other drinks](../../client/apps/platform/src/lib/catalogueExpansionDrinks.ts)
for the exact URLs and copy.

| Product group | Added routes |
| --- | ---: |
| Red, white, sparkling and other wines | 195 |
| Scotch, other whiskies, brandy and rum | 107 |
| Non-alcoholic drinks, liqueur, gin, vodka, tequila and beer | 98 |
| Total | 400 |

Cumulative coverage is 753 product pages and eight category guides. The
focused SEO suite renders the affected routes with mocked catalogue API
responses and checks uniqueness, canonical paths, shop links and the
comparison links. The 28-day Search Console read remained paused by the
connector's account limit, so selection used catalogue labels and category
coverage. Production rollout, indexing and ranking impact remain unverified.

## Remaining Drinks A–Z products, 22 November 2026

The current public Drinks A–Z directory exposes 919 distinct product URLs.
The prior notes matched 751 of those URLs. Added notes to 166 previously
uncovered listings and moved the existing Macallan 15 Double Cask and Veuve
Clicquot Yellow Label notes and SEO links to their current catalogue URLs.
The old slugs still resolve to their notes if an older listing serves them.
The requested 400 additional product pages exceeded the 166 remaining in the
directory by 234.

The [new buying notes](../../client/apps/platform/src/lib/catalogueRemainderBuyingNotes.ts)
cover beverages, glassware, gifts and other listed products. Thirty-two include
an additional comparison link validated against the public directory. The full
set of 919 primary note keys matches the live catalogue inventory. The route
tests verify rendered guidance and links plus canonical paths with mocked
catalogue responses. Search Console reads remain paused at the connector plan
limit. This change is local and awaits deployment.

## Live storefront SEO audit, 22 November 2026

Scope covered the live homepage, shop, Red Wine filtered shop, catalogue, category
directory, Rosé category, Macallan brand page, representative product pages,
robots.txt, and XML sitemap. The production browser inspection covered rendered
head metadata and JSON-LD. These checks do not establish Google indexing or
rich-result eligibility.

| Finding | Evidence | Priority |
| --- | --- | --- |
| Product buying notes are missing from the sampled live product pages | Macallan 15 and current Tignanello show the general buying FAQ without the product-specific note present in the workspace. The Red Wine filter also lacked its buying guide in the sampled live rendering. | High. Verify the release includes the local notes and check representative URLs afterward. |
| Sitemap product inventory varied during the audit | The initial response showed 1,352 location nodes and 897 distinct product paths. It included the previous Tignanello URL, which rendered Product Not Found with noindex. A later exact XML comparison showed 1,378 unique URLs, with all 918 product URLs matching the live A–Z directory. The cause of the different responses is unconfirmed. | High. Review caching and invalidation on catalogue updates. Confirm permanent redirects only for former URLs with a verified equivalent. |
| Rosé gives conflicting delivery expectations | The Rosé category metadata promises same-day nationwide delivery. Shipping policy restricts same-day to eligible FCT orders before noon and subject to stock. Homepage metadata also omits FCT eligibility and cutoff. | High. Align claims with the shipping policy in the category data and metadata. |
| Macallan 15 has contradictory cask details | The live meta description attributes the bottle to bourbon and sherry casks, while The Macallan describes sherry-seasoned American and European oak. Review the product excerpt as well. | High. Correct the catalogue record at its source. |
| Macallan brand snippet ends mid-sentence | The rendered brand description stops after “Order online in…” at 155 characters. The brand otherwise has a self-canonical, a primary heading and structured data. | Medium. Use a sentence-complete description. |

The latest sitemap included 145 brand detail pages and 254 shop URLs with a
category filter. The sampled Rosé detail page canonicalized to
`/shop?category=rose-wine`, consistent with the sitemap listing query-based
collection URLs. The homepage, shop, catalogue, category directory and sampled
current products returned a single primary heading and a canonical tag.
Macallan 15 and current Tignanello exposed Product and BreadcrumbList schema
with in-stock offers. The sitemap parsed, and robots.txt advertised it.

All 87 focused local SEO tests passed, including mocked route rendering of the
919 product notes and eight category guides. The same-day live directory had
918 entries when inspected for this audit. Search Console's connector still
paused the metrics read at its account limit. Google indexing, ranking,
rich-result status and Core Web Vitals are unverified.

Source references are the [live sitemap](https://www.drinksharbour.com/sitemap.xml),
[live catalogue](https://www.drinksharbour.com/catalogue),
[shipping policy](https://www.drinksharbour.com/shipping-info),
[Macallan producer specification](https://www.themacallan.com/en/single-malt-scotch-whisky/double-cask-15-years-old-2018-2024),
and [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

## OpenSEO implementation pass, 22 November 2026

OpenSEO returned two completed 50-page crawls. The latest flagged skipped heading
levels on shop pages and long snippets on several pages. Its page limit means the
results represent a sample. This pass reused the completed crawl.

| Search Console page, 22 October–18 November 2026 | Impressions | Clicks | Average position |
| --- | ---: | ---: | ---: |
| Asconi Agor Sweet Red Wine | 5,097 | 28 | 7.4 |
| Macallan 12 vs 15 vs 18 guide | 1,881 | 35 | 5.4 |
| Former Lakes Salted Caramel Vodka URL | 218 | 15 | 23.1 |
| Prosecco collection | 288 | 10 | 9.6 |

These are Search Console page totals across countries for the selected period,
before the local changes. The Asconi snippet now answers price, size and
availability intent. The old Lakes URL returned 404. A local fallback issues a
permanent redirect only when the current marketplace listing resolves via the
catalogue API. The current slug is in the public directory. It still needs a
live redirect check after release. No Tignanello redirect was added because
vintage equivalence was unverified.

The catalogue and sitemap now request the same product inventory and share the
same five-minute freshness policy. Product modification dates and brand and
category counts are retained. The storefront qualifies Abuja/FCT same-day
delivery and removes the nationwide same-day claim from Rosé metadata. Macallan
15 uses the producer's cask description. Shop heading order and sampled long
brand, category directory and authenticity snippets were also improved.

[OpenSEO audit](https://app.openseo.so/p/57400f23-0368-4d47-ab8b-fdb0b713aaf6/audit?auditId=a2e848ae-b0ce-4792-bf1c-d13709bbd496) ·
[Search performance](https://app.openseo.so/p/57400f23-0368-4d47-ab8b-fdb0b713aaf6/search-performance)

Changes are local. Search visibility impact must be measured after deployment.

## Catalogue-wide product metadata follow-up

OpenSEO returned 822 Search Console product URL rows for 22 October–18 November
2026. The 21 additional product snippets selected for manual copy accounted
for 6,826 impressions and 36 clicks in that baseline. They include Orijin
Spirit Mixed Drink, Old Smuggler, Four Cousins Sweet Red, Trophy Lager and
Label 5 Classic Black. These page totals are observations before the changes.

The marketplace product route now preserves usable editorial snippets, extracts
a complete sentence from longer copy when possible, and falls back to factual
catalogue names, ages or vintages when copy is missing or too thin. The same
description reaches the page metadata and social previews. The route's
canonical and tenant-specific metadata behavior are preserved. Tests exercise
all 919 catalogue fixtures and check the 21 individually written descriptions.

[OpenSEO Search Console data](https://app.openseo.so/p/57400f23-0368-4d47-ab8b-fdb0b713aaf6/search-performance)
