# Celebut × DrinksHarbour integration guide

For Celebut engineering and fulfilment teams · 3 December 2026

Use this integration to display the purchasable DrinksHarbour drinks catalogue, submit paid gifts and track fulfilment. Production activation and credentials must be confirmed with DrinksHarbour before launch.

| Endpoint | Credential | Purpose |
| --- | --- | --- |
| `GET /products` | Catalogue key | Import the purchasable marketplace catalogue in pages |
| `GET /products/{id}` | Catalogue key | Refresh content, size prices and stock |
| `POST /orders` | Order key | Submit a paid purchase and reserve its items |
| `GET /orders/{orderNumber}` | Order key | Reconcile order, fulfilment and settlement status |

Both keys use the Bearer header. Use the catalogue key for the examples in the catalogue section and the separate order key for both order endpoints. For callbacks, Celebut supplies an HTTPS receiving URL and agrees a separate signing secret with DrinksHarbour. Import the [OpenAPI definition](celebut-catalogue.openapi.json) into Postman or your API client for every endpoint and the callback schema.

The feed includes published DrinksHarbour marketplace beverages with at least one size currently available to buy. New eligible products are included automatically.

## Connect

After DrinksHarbour activates the feed, use this base URL.

```text
https://www.drinksharbour.com/api/partners/v1/celebut
```

Send `Authorization: Bearer <secret>` from your backend over HTTPS. Store the
secret in your server's secret manager and keep it out of browser code, URLs and
logs. DrinksHarbour supplies the secret separately.

| Method and path | Use |
| --- | --- |
| `GET /products?limit=50` | Start a catalogue import. The default page size is 50 and the maximum is 100. |
| `GET /products?limit=50&cursor=<nextCursor>` | Read the next page. Pass the cursor exactly as returned. |
| `GET /products/<id>` | Refresh a product by its stable DrinksHarbour ID. |

```sh
curl --fail-with-body \
  -H "Authorization: Bearer ${CELEBUT_API_KEY}" \
  'https://www.drinksharbour.com/api/partners/v1/celebut/products?limit=50'
```

The list response is `{"success":true,"data":[...],"nextCursor":null}`. The
detail response is `{"success":true,"data":{...}}`. A product response looks like this.

```json
{
  "id": "674f10000000000000000001",
  "slug": "example-wine",
  "name": "Example Wine",
  "description": "A dry red wine.",
  "type": "wine",
  "tastingNotes": { "aroma": ["Cherry"], "finish": ["Dry"] },
  "foodPairings": ["Grilled vegetables"],
  "brand": { "name": "Example Cellars", "slug": "example-cellars" },
  "category": { "name": "Wine", "slug": "wine" },
  "subcategory": null,
  "originCountry": "France",
  "alcoholic": true,
  "abv": 13.5,
  "images": [
    { "url": "https://images.example.com/wine.webp", "alt": "Example Wine bottle" }
  ],
  "currency": "NGN",
  "variants": [
    {
      "id": "674f10000000000000000002",
      "name": "750 ml",
      "volumeMl": 750,
      "unitPrice": 18500,
      "packPrice": { "minQuantity": 6, "unitPrice": 17200, "totalPrice": 103200 },
      "unitsPerPack": 6,
      "packagingType": "glass_bottle",
      "minOrderQuantity": 1,
      "orderIncrement": 1,
      "maxOrderableQuantity": 10,
      "available": true
    }
  ]
}
```

## Build a product page

| Field | How to use it |
| --- | --- |
| `id`, `slug`, `name` | Store the product ID as your integration key. Use the name for display and the slug for navigation. |
| `description`, `images[]` | Show the description and image URLs. Use your own placeholder when the array is empty. Image alt text can be null. |
| `type`, `brand`, `category`, `subcategory`, `originCountry` | Use these for browsing and filters. Each taxonomy object carries a name and slug when present. |
| `alcoholic`, `abv` | Apply your age gate when alcoholic is true. ABV is a percentage. A null ABV means unknown. |
| `variants[].id`, `name`, `volumeMl` | Each ID identifies one seller's offer for one size. Use it for selections. Two offers may have the same display name. Volume is in millilitres. |
| `packagingType`, `unitsPerPack` | Display the recorded container or case type and number of units in a pack. Gift wrapping and delivery are separate arrangements. |
| `unitPrice`, `packPrice`, `currency` | DrinksHarbour supplies the merchandise price in NGN per unit. Apply Celebut's own markup separately. A null pack price means the unit price applies at every quantity. |
| `minOrderQuantity`, `orderIncrement`, `maxOrderableQuantity` | Offer positive whole quantities within these bounds and divisible by the increment. The maximum reflects sellable checkout-warehouse stock and the seller's order limit. |
| `available` | Enable selection only when true. If all variants are unavailable or the array is empty, mark the product unavailable. |

Description, brand, category, subcategory, origin, volume and packaging type can be null.
Inventory and price can change between reads. A catalogue read does not reserve units.

## Render the product description and size selector

Use the product's short description for the introduction and its full description for the body. Render the recorded tasting notes, flavour profile, food pairings, serving suggestions, origin and production details, ingredients, allergens, dietary attributes, nutrition, awards and certifications where supplied. Missing sections can be omitted. An absent allergen or dietary field is unknown.

Each entry in `variants` represents one seller's **size**. When the shopper changes size, read the unit price, pack offer, quantity limits and availability from that same entry. Use its image when present and fall back to the product gallery. The optional `isDefault` flag identifies a seller's default size. Product-level volume describes the catalogue entry; the selected size's `volumeMl` describes the item being purchased.

For a pack offer, `packPrice.totalPrice` is the price for exactly `packPrice.minQuantity` units of that size. A null pack offer means there is no discounted pack rate for that size. Pack sizes, prices and thresholds can differ between sizes of the same product.

## Price a gift

For the example above, one bottle costs ₦18,500 and six cost **₦103,200**
(6 × ₦17,200). Ten bottles qualify for the same per-unit pack rate. Eleven
exceed the current orderable quantity. Evaluate each offer independently.

1. Refresh the selected product with `GET /products/<id>` and find the variant by ID.
2. Check that the requested quantity meets its minimum, increment and current maximum.
3. When `packPrice` exists and the quantity reaches `packPrice.minQuantity`,
   multiply the quantity by `packPrice.unitPrice`. Otherwise multiply by `unitPrice`.
4. Add Celebut's markup and any separately confirmed delivery charge. Submit the paid order using the order endpoint below.

## Keep a local catalogue in sync

Retrieve the first page without a cursor. Save each product by ID and replace
its variants with those in the response. Continue with the returned cursor until
`nextCursor` is null. Continue following the cursor even if a page is short or empty. Only remove missing products after a complete successful
import. If a request fails, retain the last completed catalogue and retry the
failed page. A detail lookup returning 404 means that product should be withdrawn.
Treat the cursor as opaque and begin each new full import from the first page.

## Handle errors

Errors return `{ "success": false, "message": "..." }`.

| Status | Meaning |
| --- | --- |
| 400 | Invalid ID, cursor, limit or unsupported list parameter |
| 401 | Missing or invalid bearer key |
| 404 | Product is outside this feed or is no longer publishable |
| 405 | `/products` supports `GET` only |
| 429 | Request limit reached. Wait for the `Retry-After` interval when provided. |
| 503 | Feed or underlying service is unavailable. Retry with backoff. |
| 500 | Temporary server error. Retry with backoff. |


## Submit a purchase

Send `POST /orders` from Celebut's backend after confirming the customer's
payment. Supply the effective price in kobo for the selected size and quantity.

```json
{
  "reference": "CB-GIFT-1034",
  "customerPaymentReference": "CB-PAY-1034",
  "ageVerified": true,
  "items": [
    {
      "productId": "674f10000000000000000001",
      "sizeId": "674f10000000000000000002",
      "quantity": 6,
      "unitPriceMinor": 1720000
    }
  ],
  "recipient": {
    "fullName": "Example Recipient",
    "phone": "+2348000000000",
    "addressLine1": "1 Example Street",
    "city": "Abuja",
    "state": "FCT"
  },
  "giftMessage": "Happy birthday"
}
```

A new order returns 201. A retry with the same reference and equivalent details
returns 200 with the existing order. A changed payload under the same reference,
unavailable quantity, or changed price returns 409. Check the catalogue again
and reconcile the Celebut purchase before resubmitting. Invalid inputs return 400.
Each size offer may appear once. The order number identifies the accepted
reservation and is safe to persist on the Celebut order.

## Order request field limits

| Field | Contract |
| --- | --- |
| `reference` | Required Celebut purchase ID, up to 80 characters. Persist before sending and reuse for retries. |
| `customerPaymentReference` | Required Celebut payment reference, up to 120 characters. |
| `items` | 1–50 distinct size offers. Both IDs are 24-character hexadecimal strings. |
| `quantity` | Integer from 1 to 10,000, also subject to that offer’s minimum, increment and available quantity. |
| `unitPriceMinor` | Positive integer in kobo **per unit**. At the example six-bottle threshold, send 1,720,000 per bottle. The merchandise total is 10,320,000 kobo. |
| `ageVerified` | Send the boolean `true` after completing age verification for a purchase containing alcohol. |
| `recipient` | Required name (80 characters), phone (7–15 digits, optional leading +), street address (250), city (120) and state (120). Destination country is Nigeria. |
| `giftMessage` | Optional, up to 500 characters. Omit when unused. |

Text fields must contain nonblank text and exclude control characters. Send JSON with `Content-Type: application/json`. For an ambiguous timeout after submission, resend the same purchase with the same reference. Persist the returned order number before updating the customer’s order screen.

## Example of an accepted order

Illustrative response. The same data fields appear in status reads and callback snapshots.

```json
{
  "success": true,
  "data": {
    "reference": "CB-GIFT-1034",
    "orderNumber": "CB-0123456789abcdef0123456789abcdef",
    "status": "confirmed",
    "updatedAt": "2026-12-03T09:00:00.000Z",
    "merchandiseTotalMinor": 10320000,
    "currency": "NGN",
    "settlementStatus": "pending",
    "fulfillment": []
  }
}
```

Use the exact returned `orderNumber` for polling. An unknown order number returns 404. `fulfillment` contains distinct fulfilment states and can be empty. It provides no line-to-state mapping. `settlementStatus` tracks payment from Celebut to DrinksHarbour. The customer may already have paid Celebut while this field is still pending.

## Read progress

Use `GET /orders/<orderNumber>` with the order key. Both endpoints return
`{ "success": true, "data": { ... } }` with the Celebut reference, DrinksHarbour
order number, merchandise total in kobo, currency, last update, order status,
fulfilment states and settlement status. Poll this endpoint to update the Celebut
customer view. The merchandise total excludes separately arranged delivery and
Celebut's own markup.

## Status values

| Field | Values |
| --- | --- |
| `status` | `pending`, `confirmed`, `processing`, `partially_shipped`, `shipped`, `delivered`, `cancelled`, `refunded`. New orders start as `confirmed`. |
| `fulfillment[]` | Distinct seller states: `pending`, `processing`, `shipped`, `delivered`, `cancelled`. Empty until a seller queue is assigned. |
| `settlementStatus` | `pending`, `paid`, `failed`, `refunded`, `partially_refunded`. Tracks Celebut's payment to DrinksHarbour. |

The `orderNumber` is `CB-` followed by 32 hex characters derived from the Celebut reference, so a retry always returns the same number.

## Order errors

Errors return `{ "success": false, "message": "..." }`. Use the status code for handling and log the message.

| Status | When | What to do |
| --- | --- | --- |
| 400 | Malformed body, field outside its limit, duplicate size line, or `ageVerified` not `true` for an alcoholic item | Fix the request. Do not retry unchanged. |
| 401 | Missing or wrong order key, or the catalogue key was used | Check the credential. |
| 404 | `GET` for an unknown order number | Check the stored order number. |
| 409 | Reference reused with different details; product outside the feed; size unavailable or not part of that product; quantity outside the current bounds; price changed; checkout warehouse changed | Refresh the product, reconcile the Celebut purchase, then resubmit. A changed purchase needs a new reference. |
| 429 | Request limit reached | Wait for `Retry-After` or `RateLimit-Reset` seconds. |
| 500 / 503 | Temporary fault, or the integration is not activated | Retry the same request with the same reference and backoff. |

## Rate limits

Requests share a per-IP limit of about 100 requests per 15 minutes. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`. Prefer status callbacks to polling; when polling, read only open orders and space reads at least a minute apart.

## Receive status callbacks

Give DrinksHarbour a fixed HTTPS URL for callbacks and agree a shared signing secret through a separate secure channel. DrinksHarbour sends `order.updated` events with an `eventId` and the same data as the status endpoint, signed as described below. Deduplicate by event ID, use `data.updatedAt` to ignore older snapshots, and respond with 2xx after accepting the event. Intermediate states can be combined into the latest snapshot, and the status endpoint remains available for reconciliation.

## Verify a status callback

Each callback is a `POST` with this body.

```json
{
  "type": "order.updated",
  "eventId": "CB-0123456789abcdef0123456789abcdef:2026-12-03T09:00:00.000Z",
  "data": {
    "reference": "CB-GIFT-1034",
    "orderNumber": "CB-0123456789abcdef0123456789abcdef",
    "status": "processing",
    "...": "same fields as GET /orders/{orderNumber}"
  }
}
```

Respond with any 2xx within 4 seconds. Redirects, timeouts and non-2xx responses are retried no sooner than five minutes later. Verify before parsing:

```js
const { createHmac, timingSafeEqual } = require('node:crypto');

function verify(rawBody, headers, secret, toleranceSeconds = 300) {
  const timestamp = headers['x-dh-timestamp'];
  const signature = headers['x-dh-signature'] || '';
  if (!/^\d+$/.test(timestamp || '') ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > toleranceSeconds) return false;
  const expected = createHmac('sha256', secret)
    .update(timestamp + '.' + rawBody)
    .digest('hex');
  return signature.length === expected.length &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
```

Compute the signature over the raw request bytes, before any JSON parsing.

## Settle with DrinksHarbour

Each accepted order starts with `settlementStatus` set to `pending`. Pay the order’s merchandise total in a single transfer using the bank details and remittance process agreed with DrinksHarbour. The status changes to `paid` once DrinksHarbour confirms the full amount, and orders are dispatched only after settlement. Agree any prepaid credit or part-payment arrangement with DrinksHarbour before launch.
