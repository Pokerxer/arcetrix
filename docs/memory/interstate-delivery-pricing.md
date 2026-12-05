---
name: Interstate delivery pricing
description: Weight/dimension-based interstate rates, doorstep vs park-pickup options, and the public pre-checkout estimate endpoint (audit item 2)
type: project
---

As of 2026-12-04, interstate marketplace delivery is priced from **parcel weight × destination zone**, replacing the flat per-zone fees in `server/data/shipping-zones.js` (which charged e.g. ₦20,000 to Lagos whether the cart was one ₦9,000 bottle or ₦160,100). The old zone table is still the source for tenant-storefront quotes, distance pricing and the order-write fee floor — do not delete it.

## Where things live

- `server/data/interstate-rates.js` — editable plain-JS config: destination zones (same state groupings as the old `STATE_ZONES`), `INTRA_STATE` same-state table, `LGA_DELTAS` (outer/riverine LGAs), `MAX_FEE`, and `quoteInterstate({ originState, destinationState, destinationLga, weightKg })`.
- `server/services/delivery/parcelWeight.js` — weight derivation per size variant: `shippingWeight` → `weightGrams` + packaging → `volumeMl` + tare (glass/can/plastic/keg tables) → size-code parse (`'70cl'`, `'pack-6'`, `'500g'`). `cartWeightKg(lines)` sums line quantities, floor 500 g.
- `server/services/delivery/estimate.service.js` — Mongo layer. Loads published/active SubProducts + same-Product alternatives from other tenants (all public-safe projections — `costPrice` and tenant ids are never selected or returned), groups lines by fulfilling tenant, prices each group, aggregates options.
- `server/controllers/deliveryEstimate.controller.js` + `POST /api/shipping/estimate` in `server/routes/shipping.routes.js` — public (no auth), express-validator validated, per-endpoint express-rate-limit limiter (60/15 min, in-process store — no Redis, per the standalone runtime agreement).
- Client wrapper: `fetchDeliveryEstimate()` in `client/apps/platform/src/lib/api.ts` (checkout UI wiring is owned by the checkout agent).

## Pricing model

`fee = round100(baseFee + max(0, ceil(weightKg) − includedKg) × ratePerKg + lgaDelta)`, clamped to `[baseFee, 45,000]`. Doorstep includes 2 kg in the base; park pickup includes 5 kg and is always cheaper with a shorter ETA. Same-state fulfilment (origin state == destination state) always prices from `INTRA_STATE` (₦2,500 base doorstep / ₦1,000 pickup). Free-delivery thresholds (₦2M FCT / ₦10M elsewhere) zero out all option fees like the order floor expects.

Example — 2× 70cl bottles (~2.56 kg): to Abuja Municipal (FCT tenant, intra) doorstep ₦3,000, pickup ₦1,000; to Lagos (FCT origin) doorstep ₦7,000, park pickup ₦2,500 with pickup points (Jibowu/Oshodi/Ojoo) — versus the old flat ₦20,000 either way. Where the same Product is also sold by an approved tenant in the customer's state, the estimate routes to that tenant (intra rates, `sameStateFulfilled: true`), consistent with orders routing via `SubProduct.tenant` ownership.

## Response shape (what checkout can render)

`{ currency:'NGN', destination, weightKg, parcels, isFree, sameStateFulfilled, freeDeliveryThreshold, options:[{ type:'doorstep'|'pickup', label, currency, fee, daysMin, daysMax, eta:'3–5 days', points?:[{name}] }], fulfilledBy:[{ name, slug, state, items:'local'|'interstate', weightKg }] }`.

## Marketplace checkout (2026-12-05)

- `POST /api/shipping/estimate?checkout=true` resolves the checkout cart and returns the payable rate for the **chosen delivery option**. `services/delivery/checkoutParcel.service.js` groups parcels by the seller who owns each listing and uses its selected variants; the response carries the selected option's `fee`/`baseFee`/days plus an `options` array (doorstep + park collection, each with fee, eta, `checkoutAvailable` and `points`) so the checkout can render the choice. The product page and cart show doorstep estimates with the same seller when a variant is selected.
- Checkout uses parcel quotes outside FCT. The amount guard and order write recompute the pre-discount fee from the selected lines and destination **through the same function** — `getParcelCheckoutRate` is the single pricing pipeline shared by the estimate response, `checkoutAmountGuard` and the order write, so all three agree by construction. The **legacy zone floor is kept as a minimum where it is higher** (`applyLegacyZoneFloor`: 0 when the free-delivery threshold is met, else `min(zone fee, DISTANCE_MIN_FEE)` — the ₦2,500 semantics the legacy order write enforces). The order stores the server-calculated day range. Local FCT and legacy payment returns use their existing quote paths.
- **Delivery option selection**: the checkout sends `option` with the quote and `shippingInfo.option` (+ `pickupPoint` when pickup) with the order. The order write normalises the option (`normaliseDeliveryOption`), refuses an option on any non-parcel pricing path, verifies the fee through `verifyParcelCheckoutRate`, and records `shippingInfo.optionType/pickupPoint` + `shippingMethod: 'pickup'` (Order schema enum already had `pickup`; `shippingInfo` gained `optionType`/`pickupPoint` fields).
- **Park pickup is data-gated**: `interstate-rates.js` marks every pickup quote `checkoutAvailable: false` with empty `points`, and requesting `option: 'pickup'` throws until the rate table carries **confirmed carrier pickup locations** (accepting payment for collection also needs a fulfilment workflow). The full selection machinery is wired and activates with no further code change; while unconfirmed, the checkout renders pickup as an informational estimate row — never a disabled control (audit item 10 rule).
- **Flow scoping is server-side**: `services/delivery/parcelFlow.js` — `PARCEL_QUOTE_SOURCE` + `isTenantScopedRequest(req)` (`x-tenant-slug`/`x-is-tenant-site`, injected by the platform middleware on tenant subdomains only) + `isParcelCheckoutRequest(shippingInfo, req)`. The parcel path is honoured only for marketplace requests; a tenant-scoped request keeps the legacy zone pricing even if the body declares `source: 'parcel'`. The guard and the order write gate **identically** — the four payment-init controllers pass `req` into `verifyCheckoutAmount` for this. Both files cite each other; if one changes, the other must change with it.
