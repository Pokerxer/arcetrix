# Fez Delivery: Business API

Checked 2026-12-05. Not integrated. Fez is also quotable through Shipbubble
(see shipbubble.md).

- Docs (official GitBook): https://fez-delivery-co.gitbook.io/fezcorporate-api-docs
  (full text at `/llms-full.txt`)
- Sign up: sandbox at https://b2b-dev.fezdelivery.co/ ; production at
  https://businessportal.fezdelivery.co/register. **Self-serve.**
- Keys: in the B2B portal, open the side menu → Developers → Manage Keys, and get the secret key.
- Sandbox base URL: `https://apisandbox.fezdelivery.co/v1`. The production host is not stated
  in the docs; the WordPress plugin uses `https://api.fezdelivery.co/`.
- Auth: `POST /user/authenticate` with `{ user_id, password }` returns `authToken` and
  `expireToken`. Every call then sends `Authorization: Bearer <authToken>` **and**
  `secret-key: <org secret>`.
- Endpoints:
  - orders: create, get, update, delete, cancel (refunds to the business wallet),
    search, search by your own waybill number, manifest, status counts;
  - **Fetch Delivery Cost**, which is per state; omit the state to get all states;
  - Delivery Time Estimate, Track, Pickup Hubs, States;
  - international import and export;
  - Smart Lockers;
  - users;
  - **webhooks**: register an order webhook, which is called whenever an order's status changes.
- Pricing note: Delivery Cost is **state-based**, which differs from Shipbubble's address
  and weight quotes. Check how weight factors in before relying on it.
- Unofficial Go client: github.com/kellslte/fez-logistics.

## Test status (2026-12-05)

- The user supplied the org **secret key**. It is stored in `server/.env` as `FEZ_SECRET_KEY`.
- The key alone fails on both hosts: "Authorization token is missing". Sent as a Bearer
  token it fails with "Invalid session". A login is required: `POST /user/authenticate`
  `{user_id, password}` returns `authToken`.
- The user must add `FEZ_USER_ID` and `FEZ_PASSWORD` to `server/.env` **themselves**;
  Claude does not handle passwords. Then run
  `cd server && node scripts/fez-cost-check.js .env`. It logs in on the sandbox and
  live hosts and prints FCT→Lagos costs for 1–340 kg. It never prints the credentials.
- It is not yet known whether the key belongs to sandbox or live.

### Result (2026-12-05)
- The credentials are a **sandbox** account: sandbox login succeeded, live login failed with
  "Invalid username or password".
- Sandbox FCT→Lagos `/order/cost` (totalCost = cost + 7.5% VAT + 10% fuel surcharge):
  1 kg ₦5,875 · 18 kg ₦23,500 · 34 kg ₦42,300 · 90 kg ₦108,100 · 170 kg ₦202,100 · 340 kg ₦401,850.
- These are almost the same as Fez's quotes through Shipbubble: 18 kg ₦24,660,
  34 kg ₦43,150, 90 kg ₦107,865, 170 kg ₦200,315, 340 kg ₦396,771. Going direct saves
  about ₦0–1,200 per shipment, so a direct integration is not worth it unless
  Fez offers negotiated business rates. Sandbox prices may differ from live.
