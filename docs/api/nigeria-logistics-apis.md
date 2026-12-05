# Nigerian logistics APIs: which ones you can integrate

Checked 2026-12-05. "Confirmed" means the docs page loaded and showed API content.
Nothing here has been called live or integrated. See also
[gig-logistics.md](./gig-logistics.md) and [speedaf.md](./speedaf.md).

## Public docs, self-serve keys (confirmed)

| Provider | Type | Docs | Auth / keys | Notes |
|---|---|---|---|---|
| **Shipbubble** | Aggregator (many local and international couriers, GIG included) | https://docs.shipbubble.com | Keys in the dashboard (Settings → API keys & webhooks). Test keys start `sb_sandbox_…`, live keys `sb_prod_…` | Rates, COD, insurance, shipments, returns, tracking, **webhooks**. Live bookings draw from a prefunded wallet. Full guide: [shipbubble.md](./shipbubble.md) |
| **Terminal Africa (TShip)** | Aggregator (DHL, Aramex, FedEx and local carriers) | https://docs.terminal.africa/tship | Create a Terminal account and get API keys from it. A community Node SDK takes a secret key. | Rates, rate cards, pickups, shipments, packaging, **webhooks**, reconciliation |
| **Travo** | Lagos courier and dispatch | https://services.travo.ng/developers/ | `Authorization: Bearer <API key>`; "Get API keys" on that page | `POST https://app.travo.ng/v1/quotes` from plain addresses (no lat/lng). Amounts are in **kobo**. Has webhooks. |
| **Sendbox** | Local and international shipping | https://docs.sendbox.co (developer login at developers.sendbox.co) | Developer account | Ready-made WooCommerce, Shopify, Magento and OpenCart plugins, plus webhooks |
| **Fez Delivery** | Courier with Smart Lockers | https://fez-delivery-co.gitbook.io/fezcorporate-api-docs | Self-serve B2B portal → Developers → Manage Keys; Bearer token **plus** `secret-key` header | State-based delivery cost, order lifecycle, tracking, webhooks, lockers. See [fez-delivery.md](./fez-delivery.md) |
| **GIG Logistics** | Nationwide courier | https://dev-thirdpartynode.theagilitysystems.com/docs/ | Merchant email and password → `access-token` header. **You need GIG to set up the account.** | Full public Swagger; no webhooks; see gig-logistics.md |

## Contact sales; no public docs found

| Provider | What was found |
|---|---|
| **Speedaf** | No public API. Ask ng.info@speedaf.com (see speedaf.md). |
| **Topship** | topship.africa/developers exists, but the page is rendered by JavaScript and no API text could be read. Unverified. |
| **Kwik Delivery** | kwik.delivery/developers returns 404. Third-party listings claim an API exists. Unverified. |
| **Konga Logistics (KXpress)** | No usable public docs. kxpress.ng/api-integration says you must register as a client, then request API integration from the dashboard. A docs page exists only on a TEST subdomain (test-logistics.konga.com/documentation) and shows placeholder samples (`Bearer KEY_123`, OAuth 2.0 and scoped keys, `POST /v1/shipments`), so it is not a real reference. Production logistics.konga.com/documentation is empty. Konga did not appear among the couriers Shipbubble quoted. Checked 2026-12-05. |
| **DHL Express / Aramex** | Both have global developer portals (developer.dhl.com, developer.aramex.com), but they need a business account. They are international, so they do not suit local delivery. These portals blocked automated checks. |

## Recommendation for DrinksHarbour

- **Fastest to start:** **Shipbubble** or **Terminal Africa**. One integration covers many
  couriers, including GIG; both have self-serve sandbox keys and webhooks.
  The trade-off is that the aggregator takes a margin and stands between you and the courier.
- **Simplest API:** **Travo** (Bearer key, plain addresses). It covers Lagos only.
- **Direct with one courier:** **GIG**. Its API is full, but you must request access
  and poll for tracking.
- Before choosing any of them, **confirm the courier will carry alcohol** (sealed wine and spirits).
