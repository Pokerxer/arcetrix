# DrinksHarbour Catalogue API for Celebut

The API lets Celebut import selected drinks into its gifting catalogue. It
provides product content, Nigerian naira prices and variant availability.

Import the [OpenAPI definition](celebut-catalogue.openapi.json) into Postman or your API client. It covers the catalogue, order and status-callback contracts.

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
4. Add Celebut's markup and any separately confirmed delivery charge. Handle order
   submission and fulfilment through the agreed pilot process.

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

For paid purchases and fulfilment updates, see the [Celebut order integration](celebut-orders.md).
