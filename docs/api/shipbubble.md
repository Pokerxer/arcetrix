# Shipbubble API: how to use it

Read 2026-12-05 from https://docs.shipbubble.com. The full docs are a single file at
`https://docs.shipbubble.com/llms-full.txt`, and there is a GitBook MCP server at
`https://docs.shipbubble.com/~gitbook/mcp`. Postman collection:
https://documenter.getpostman.com/view/23593729/2sAYJ9AJJr

**Not integrated.** No live call has been made yet. See
[nigeria-logistics-apis.md](./nigeria-logistics-apis.md) for how it compares with the alternatives.

Shipbubble is an aggregator. One integration returns rates from many couriers
(Kwik, Dellyman, Routely, DHL and others, plus GIG and other partners), and you
book whichever one you pick.

## Setup

1. Create an account at https://app.shipbubble.com/register.
2. Go to **Settings → API keys & Webhook** and generate a key. You get a test key as well.
3. **Enable API access** on the account.
4. Expect KYC and a **funded wallet** before live bookings. A 400 error can mean
   "no kyc" or "insufficient wallet balance". Shipments are paid from the wallet.
5. An account ships only **from its own country**, so one Nigeria account covers us.

## Basics

- Base URL: `https://api.shipbubble.com/v1`
- Auth header: `Authorization: Bearer <key>`. Test keys start `sb_sandbox_…`, live keys `sb_prod_…`.
  Keep the key on the server only.
- Response envelope: `{ status: "success"|"failed", message, data, errors[] }`.
  Check `status`, not `message`.
- Errors: 400 for account problems (KYC, wallet), 401 for a bad key, 403 when the key
  lacks permission, 422 for an invalid body, 429 when rate-limited (per key),
  503 when a third party is down (contact them).
- Lists are paginated with `?Page=1&PerPage=50`.

## Checkout flow

### 1. Validate addresses, once per address

`POST /shipping/address/validate`
```json
{ "name": "...", "email": "...", "phone": "+234...", "address": "15 Babatunde Jose St, Victoria Island, Lagos, Nigeria",
  "latitude": 6.43, "longitude": 3.43 }
```
This returns `data.address_code`, an integer. **Store it**: the warehouse or sender
address needs it once, and each customer address needs it once.

- Latitude and longitude are optional. When you send them, they override the address string.
- Pricing: **50 free validations, then ₦5 each.** Cache the codes; don't revalidate the same address.
- Related endpoints: `GET /shipping/address` (list), `GET /shipping/address/:code`,
  and an edit endpoint.

### 2. Get rates

`POST /shipping/fetch_rates`. To limit the rates to certain couriers, use
`POST /shipping/fetch_rates/:service_codes`, for example `/fetch_rates/kwik,dhl`.
```json
{
  "sender_address_code": 98794022,
  "reciever_address_code": 12345678,
  "pickup_date": "2026-12-06",
  "category_id": 69709726,
  "package_items": [
    { "name": "Jameson 70cl", "description": "Irish whiskey", "unit_weight": "1.4", "unit_amount": "25000", "quantity": "2" }
  ],
  "package_dimension": { "length": 30, "width": 20, "height": 35 },
  "service_type": "pickup",
  "delivery_instructions": "Call on arrival"
}
```
- The field is spelled **`reciever_address_code`**, with that misspelling, in the API.
- Weights are in kg, dimensions in cm, amounts in naira (as strings in the example).
- `category_id` comes from `GET /shipping/labels/categories`. Box sizes come from
  `GET /shipping/labels/boxes`.
- The response has `data.request_token` and `data.couriers[]`. Each courier has
  `courier_id`, `service_code`, `total`, `vat`, `pickup_eta`, `delivery_eta`,
  `is_cod_available`, `service_type` (pickup or dropoff) and `insurance`.
  The response also includes `cheapest_courier` and `fastest_courier`.
- Rules: requests **after 6 PM WAT are processed the next day**; `pickup_date` can be
  at most 7 days ahead; the `request_token` expires after 7 days.

### 3. Book after payment

`POST /shipping/labels`
```json
{ "request_token": "...", "courier_id": "...", "service_code": "...",
  "insurance_code": "optional", "is_cod_label": false }
```
The response has `data.order_id` (for example `SB-2CF48224272`), `courier` contact
details, `status: "pending"`, `payment.shipping_fee` and **`tracking_url`**, which
can be shown to the customer.

To cancel, call `POST /shipping/labels/cancel/:order_id`. This works only for a
shipment **scheduled for a future date that hasn't been processed yet**.

### 4. Track with webhooks; polling is optional

- Polling: `GET /shipping/labels` returns all labels. `GET /shipping/labels/list/SB-1,SB-2`
  returns up to 50 specific orders.
- **Webhooks:** set the URL in the dashboard. Shipbubble POSTs on each event. Your
  endpoint must return **200 within 15 seconds**; failed deliveries are retried
  every 5 minutes, 5 times.
- **Verify every webhook:** the `x-ship-signature` header is an HMAC-SHA512 of the
  body, keyed with your API key.
- Events: `shipment.label.created`, `shipment.status.changed`, `shipment.cancelled`,
  `shipment.cod.remitted`, `shipment.sla.updated`, `shipment.waybill.updated`.
- Statuses: `pending` → `confirmed` → `picked_up` → `in_transit` → `completed`,
  or `cancelled`.
- In the sandbox, `POST /shipping/labels/webhooks/:order_id` with
  `{ "status_code": "picked_up" }` fires a test webhook.

## Other features

- **Cash on delivery:** set up the COD profile and enable it in the dashboard first.
  Then pick a rate where `is_cod_available` is true and book with `is_cod_label: true`.
  `cod_remit_days` on the rate says when the money is paid out. Remittance triggers
  the `shipment.cod.remitted` webhook.
- **Insurance:** call Get Insurance Rates and pass the code to `insurance_code` when booking.
- **Wallet:** use the balance endpoint and the wallet-fund request endpoint.
- **Returns:** there is a return-shipment rates endpoint. A duties calculator (beta)
  covers international shipments.
- **Courier list and coverage:** `GET /shipping/couriers` lists the couriers, and a
  coverage endpoint lists the states each courier can reach.

## Fit for DrinksHarbour

- **Alcohol looks accepted.** Shipbubble's own examples ship Jameson and Hennessy.
  Still confirm with them in writing, and check that each courier you enable will
  carry it.
- One request returns many courier quotes, so the checkout could show options or
  pick the cheapest.
- Proposed server shape, not built: store the warehouse `address_code` per tenant
  location; validate the customer address at checkout; call `fetch_rates` and show the
  options; call `POST /shipping/labels` once payment is confirmed; handle the webhook
  (signature checked) to update the order's delivery status.

## Observed sandbox behaviour (2026-12-05, our test key)

The first live calls were made after the user enabled API access in the dashboard.
Before that, every call returned 400 "Enable API access in your dashboard to continue".

- `GET /shipping/wallet/balance` returned `{ currency: "NGN", balance: 999999 }`. The sandbox wallet is pre-funded.
- `GET /shipping/couriers` lists only fake couriers: `test_1_courier`, `test_2_courier`, `test_3_courier`.
  Real courier codes (kwik, dellyman and others) appear only with a live key.
- `GET /shipping/labels/categories` returned 11 categories: Hot food 98190590,
  Dry food and supplements 24032950, Electronics and gadgets 77179563,
  **Groceries 2178251**, Sensitive items 67658572, **Light weight items 20754594**,
  Machinery 67008831, Medical supplies 57487393, Health and beauty 99652979,
  Furniture and fittings 25590994, Fashion wears 74794423.
  **There is no drinks, beverage or alcohol category.** Ask Shipbubble which one to
  use for wine and spirits; Groceries is the likely fit. Confirm whether the live
  categories and IDs match these.
- `POST /shipping/address/validate` accepted public landmark addresses and returned
  `address_code`, `formatted_address`, `street_no`, `street`, `city`, `state` and
  `country_code`.
- `POST /shipping/fetch_rates` (VI → Ikeja, 2 × 1.5 kg, box 30×20×35) returned a
  `request_token` and 3 couriers:
  - Bubble Express: pickup, ₦1,272, 2–3 working days
  - Millie Express: dropoff, **₦1,680.6**, 12–48 hours
  - Richard Express: pickup, ₦1,953, 2–5 working days
  - None had COD available. `cheapest_courier` and `fastest_courier` were both present.
- **Totals can have decimals**, for example 1680.6. Convert to kobo with
  `external/protocol.js` `minor()` and don't assume whole naira.
- **Dropoff options appear in the results.** Filter them out at checkout unless
  customers can drop parcels off themselves; our sellers need pickup.

## Observed LIVE rates (2026-12-05, Saturday): Abuja (Jabi Lake Mall) → Lagos (Ikeja City Mall)

The live key is in `server/.env` as `SHIPBUBBLE_ACCOUNT_DRINKSHARBOUR_LIVE`, which is
gitignored. Quotes only were requested; no label was booked and no wallet charge was made.
The live categories match the sandbox list, and there is still no drinks category.
Category used: Groceries. Pickup date: the next day.

| Courier | 2 × 17 kg cartons (12 × 75cl) | 2 × 9 kg packs (24 cans) | Delivery ETA | Pickup ETA |
|---|---|---|---|---|
| Speedaf Express | ₦40,095 | ₦22,895 | 9–12 working days | 2–5 days |
| GIG Logistics | ₦41,619.06 | ₦26,467.34 | 6–9 working days | 2–5 days |
| Fez delivery | ₦43,149.50 | ₦24,659.50 | 6–9 working days | 1–4 days |
| Redstar | ₦43,545.50 | ₦25,574.50 | 6–9 working days | 2–5 days |
| Sendbox (DHL Express) | ₦165,007 | ₦92,800 | 6–9 working days | 1–4 days |
| Topship (Premium) | ₦211,643.68 | ₦101,554.33 | 22–25 working days | 6–9 days |

All quotes were pickup only, and none offered COD. **GIG and Speedaf are reachable
through Shipbubble**, so neither needs its own API integration (see gig-logistics.md
and speedaf.md). The ETAs look long; check them again on a weekday.

### Volume quotes (live, same route, pickup)
| Load | Cheapest | Others |
|---|---|---|
| 10 × 9 kg (90 kg) | GIG ₦69,951 | Redstar ₦87,317 · Speedaf ₦100,295 · Fez ₦107,865 |
| 10 × 17 kg (170 kg) | GIG ₦103,039 | Redstar ₦147,225 · Speedaf ₦186,295 · Fez ₦200,315 |
| 20 × 17 kg (340 kg) | Redstar ₦274,528 | Speedaf ₦369,045 · Fez ₦396,771 · **no GIG quote** (likely a weight cap) |
| Drop-off, 1 kg | Fez Self Pick-up ₦3,655 | none for 18 kg or more |

### Abuja (Jabi) → Jos (Ahmadu Bello Way), live, pickup, cheapest first (2026-12-05)
| Load | Quotes |
|---|---|
| 1 kg | Speedaf ₦5,777 · GIG ₦6,960 · Fez ₦7,937 · Sendbox/DHL ₦9,693 · Redstar ₦13,788 |
| 18 kg | GIG ₦24,345 · Fez ₦24,660 · Speedaf ₦25,982 · Redstar ₦38,369 |
| 34 kg | GIG ₦35,606 · Fez ₦43,150 · Speedaf ₦48,342 · Redstar ₦65,997 |
| 90 kg | GIG ₦67,442 · Redstar ₦104,039 · Fez ₦107,865 · Speedaf ₦126,602 |
| 170 kg | GIG ₦98,167 · Redstar ₦191,866 · Fez ₦200,315 · Speedaf ₦238,402 |
| 340 kg | Redstar ₦378,500 · Fez ₦396,771 · Speedaf ₦475,977 (no GIG again, which supports the 170–340 kg cap) |

Fez prices are **identical** to Abuja→Lagos, so Fez is a flat interstate table. Jos is no
cheaper than Lagos despite being much closer, except with GIG at 34 kg and above.
