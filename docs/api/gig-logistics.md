# GIG Logistics (GIGL) API — how to use it

Researched 2026-12-05. **Not integrated yet**: nothing in `server/` calls GIGL.
The machine-readable spec is saved beside this file:
[`gig-logistics.openapi.json`](./gig-logistics.openapi.json), which is OpenAPI 3.0.3
taken from GIGL's public Swagger page.

## Where the docs actually are

- `giglogistics.com/developer/` is a marketing page only. It has no endpoints and
  only a "Reach Out" link to `/contact-us`.
- The real API reference is the Swagger UI at
  **https://dev-thirdpartynode.theagilitysystems.com/docs/**. GIGL's backend is
  "Agility Systems". GIGL's own WordPress plugin, `gig-logistics-delivery` on
  wordpress.org, names this API as official.

| Environment | Base URL |
|---|---|
| Test / sandbox | `https://dev-thirdpartynode.theagilitysystems.com` |
| Live | `https://thirdpartynode.theagilitysystems.com` |

## Getting credentials

You need a **GIGL merchant (e-commerce/corporate) account**. The API logs in with
that account's email and password; there is no separate API key.

- Sign up: https://app.giglogistics.com/sign-up. The plugin also points to the
  merchant login at https://gigagilitysystems.com/Login/.
- Test and live use **different accounts**. Ask GIGL (info@giglogistics.com or
  the developer page's "Reach Out") for a **test account** on the dev server and
  for API access on your live account.
- `CustomerCode` (for example `ECO038082`) is your merchant code. The `/price`
  endpoint needs it; `/price/v3` does not.

## Auth

```
POST /login
{ "email": "...", "password": "..." }
→ { message, apiId, status, data: { "access-token": "...", userId, UserChannelCode, ... } }
```

Send the token on every other call as the header **`access-token: <token>`**.
This is not `Authorization: Bearer`. The official plugin caches the login response
for **10 minutes** and then logs in again. Do the same, and keep the credentials
in server env only.

Every response has the same envelope: `{ message, apiId, status, data }`.

## Core flow for storefront delivery

1. **Get a price.** Call `POST /price/v3`; the official plugin uses this endpoint.
   ```json
   {
     "SenderLocation":   { "Latitude": 6.451,  "Longitude": 3.4844 },
     "ReceiverLocation": { "Latitude": 6.6018, "Longitude": 3.3515 },
     "SenderStationId": 3, "ReceiverStationId": 3,
     "VehicleType": 1,
     "IsPriorityShipment": false,
     "PickUpOptions": 1,
     "ShipmentItems": [
       { "ItemName": "Blue Label 75cl", "Quantity": 1, "Weight": 1.5,
         "IsVolumetric": false, "ShipmentType": 1, "Value": 250000 }
     ]
   }
   ```
   The response's `data.GrandTotal` is the shipping cost. Also returned:
   `data.InsuranceValue` and `data.vat`.
   - **Lat/lng is required.** The plugin geocodes addresses first; it uses Geoapify.
   - Station IDs come from `GET /localstations/get`.
2. **Book the shipment** after payment succeeds, with `POST /capture/preshipment`.
   - `SenderDetails`: `SenderName`, `SenderPhoneNumber`, `SenderAddress`,
     `InputtedSenderAddress`, `SenderLocality`, `SenderLocation{Latitude,Longitude}`,
     and optionally `SenderStationId`.
   - `ReceiverDetails`: the same fields for the receiver, plus an optional
     `DestinationServiceCenterId`.
   - `ShipmentDetails`: `VehicleType` (required), `IsCashOnDelivery`,
     `CashOnDeliveryAmount`, `PickUpOptions`, and `IsPriorityShipment`.
   - `ShipmentItems[]`: the same item fields as the price call.
   - The response's **`data.Waybill`** is the shipment ID. Store it on the order.
3. **Track** with `GET /track/mobileShipment?Waybill=<wb>`.
   `data.fullTrackHistory[]` has one entry per scan. The last entry's
   `scanStatusIncident` is the current status. For several waybills at once, use
   `POST /track/multipleMobileShipment`. To read the booked details, use
   `GET /get/preshipment?Waybill=<wb>`.
4. **Invoice.** `POST /invoice/generate` produces a shipment invoice.

### Enum values

- `VehicleType`: 0 = Car, 1 = Bike, 2 = Van, 3 = Truck. This mapping is stated in
  the spec.
- `PickUpOptions`: 0 or 1. The plugin always sends **1**; this is likely
  "pickup from sender", but the spec does not label it.
- `ShipmentType`: 0, 1 or 4. The plugin sends **1** for regular parcels.
  0 and 4 are not labelled; 4 appears with `HaulageId` and is likely haulage.
- `CustomerType`: 0 or 1. It is used only by the older `/price`.

Confirm the unlabelled values with GIGL before going live.

## Other endpoints

| Area | Endpoints |
|---|---|
| Price | `/price` (older; needs `CustomerCode`), `/price/bulk`, `/dropOff/price`, `/dropOff/price/bulk` |
| Shipment | `/capture/bulk/preshipment`, `/capture/preshipment/shein` |
| Drop-off at a GIGL centre | `/create/dropOff`, `/create/dropOff/bulk` |
| Geo data | `/localstations/get`, `/internationalStations/get`, `/serviceCentresByStation`, `/lga/active?StateId&Search&Limit&Skip`, `/country/get`, `/homedelivery/active` |
| Account | `/companyDetails/get`, `PUT /chargeWallet` (bill payments; not shipping) |
| International | `/intlShipment/price`, `/intlShipment/create` (out of Nigeria), `/intlShipment/inbound/{price,create,history,details}` |

## Notes for DrinksHarbour

- **Alcohol:** check GIGL's prohibited-items list
  (https://giglogistics.com/prohibited-items/) and your merchant agreement before
  shipping spirits.
- **No webhooks are documented.** Status updates mean polling
  `/track/mobileShipment`, or the bulk tracking endpoint on a schedule.
- **Cash on delivery** is supported: set `IsCashOnDelivery` and
  `CashOnDeliveryAmount`.
- **Unverified:** no call has been made against either server yet, because there
  are no credentials. The response field names above come from the spec and from
  GIGL's own plugin code, not from live calls.
