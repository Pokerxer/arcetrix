---
name: Shop personalization
description: Browser-consented catalogue affinity for the default Shop order, 2026-11-22.
type: project
---

`/shop` renders a generic, crawlable page on the server. When Preferences are
enabled, browsers use taxonomy from the past 30 days of explicit searches
and product views. The profile contains catalogue keys for product type,
subtype, category, subcategory and brand. It has no raw search terms or account
identifier. Clearing search history removes search-derived signals. Withdrawing
Preferences clears the whole profile.

`ShopClient` sends a bounded `x-shop-interests` header with private, uncached
requests. The public search API validates the header and ranks by taxonomy
specificity and recency before selecting a page. Location-aware browsing ranks
only after resolving offers. Typed searches, deals, explicit sorts and price
ranges without a location use the standard order. The last case preserves the
existing post-pagination price filtering. Public Shop URLs and HTML carry no
personalized profile.

The browser sends `[taxonomy key, weight]` pairs. Related interactions add
weight, product views count more than searches, and contribution decreases
after 7 and 14 days. An individual interaction counts a key once and the total
per key is capped at 36. The server still accepts the original array of plain
keys. Release the API before the storefront if deploying separately.

Registered marketplace customers can enable Shop personalization in My
Account. Enabling imports eligible recent activity from the current browser.
The signed-in browser loads the account profile regardless of local cookie
preferences. Only taxonomy events are synced, via authenticated,
non-cacheable `/api/users/me/shop-interests` requests. The UI keeps the
synced profile in memory and clears it on account change. Updates are scoped
to the authenticated customer and to the current consent generation. Disabling
removes the profile and invalidates writes from devices with the old generation.
