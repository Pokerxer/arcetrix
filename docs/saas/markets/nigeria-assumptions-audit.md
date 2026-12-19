---
name: nigeria-assumptions-audit
description: 2026-12-16 read-only audit of Nigeria-specific assumptions that block UK/IT/CH tenants, with file:line and migration risk
type: reference
updated: 2026-12-16
---
# Nigeria-specific assumptions (audit 2026-12-16)

Read-only audit (Explore agent, spot-checked by lead). Line numbers drift; grep
the pattern if a line has moved. Spot-verified: CHF missing from
`server/constants/currencies.js` and `Order.currency` enum; geocoding locked to
`country:NG` in `models/Tenant.js` and `services/places.service.js`.

**Bottom line:** a UK/IT/CH business cannot complete signup today, and if let in,
payments, storefront, delivery, accounting and SaaS billing behave as Nigerian.
Minor-unit ×100 maths is safe for GBP/EUR/CHF (2 decimals).

## Top 10 blockers (fix order = roughly this order)

| # | Where | Assumption | Risk |
|---|---|---|---|
| 1 | `server/routes/tenant.routes.js:51-75`, `controllers/tenant.controller.js:675-698`, admin `validators/create-tenant.schema.ts:161-190` | Signup requires NG phone, CAC, TIN, BVN, 10-digit bank; forces NGN + Nigeria | high |
| 2 | `constants/currencies.js`, `models/Order.js:274`, admin `lib/currency.ts:31-37` | No CHF; `isBaseCurrency` hard-codes NGN | high |
| 3 | `services/payment.service.js:25,131,244,417-425` | One env-wide gateway; Korapay hard-codes NGN | high |
| 4 | `services/storefrontCurrency.js:12`, `storefrontGateway.js:15`, `marketplacePaymentTrust.js:125` | Paystack currencies only; marketplace requires NGN | high |
| 5 | `customerInvoice/sync.js:36`, `creditNote.service.js:75`, `tax.pos-capture.js:8` | Invoice posting, credit notes, POS VAT capture NGN-only | high |
| 6 | `ermKorapayBilling.service.js`, `billingWebhook.service.js:57`, `planTransition.service.js:32`, `config/erm-plans.js` | Subscription billing + plan prices NGN-only; provider enum paystack/korapay | high |
| 7 | `models/Address.js:66-69` | Country enum NG/UK/US/GH/ZA (no IT/CH; "UK" not ISO GB); `state` required | high |
| 8 | `models/Tenant.js:916`, `services/places.service.js:42` | Geocode/autocomplete restricted to Nigeria | high |
| 9 | `services/storefrontShipping.service.js:26`, `data/shipping-zones.js` | "Delivery supports Nigeria only"; state/LGA zones in NGN | high |
| 10 | Tenant has no timezone; `shift.helpers.js:41` UTC+1 no DST; Lagos-time jobs; `+01:00` literals | Day boundaries wrong in Europe in summer | high |

## Other findings (medium/low)

- Tenant defaults: `defaultCurrency` NGN, `country` "Nigeria", POS `taxRate` 7.5, `currencySymbol` ₦, `lga` + Nigerian `normaliseState`.
- `SalesOrder` / `salesOrder.service.js:468`: `body.currency || 'NGN'`.
- `payment.service.js:30` Stripe default `'ngn'`; `opayCashier.js:61`, `tableCheckout.service.js:104` require NGN.
- `order.controller.js:55,393-396,463`: NGN currency, NG state shipping floor, loyalty per ₦100.
- Phone normalisation adds 234: `sms.service.js:39-45`, `guestOrderTracking.js`, `referral.helpers.js:33`, `user.routes.js:111,158,192`.
- `ors.service.js:9-10` warehouse origin defaults to Abuja.
- Messages in `en-NG`/₦: `email.service.js`, `sms.service.js:48`, `whatsapp.service.js:35`, `businessEmails.js`.
- Admin: VAT 7.5 "Nigerian VAT" help text (POS settings, settings); printed docs fixed Abuja letterhead (`utils/print/print-shared.ts`); ~170 `en-NG` formatters; `currency-ngn.ts` used on venue/marketplace/ads/wallet screens.
- Platform: checkout (`app/checkout/page.tsx`) NGN, LGA required, Korapay label; `AddressForm.tsx` Nigerian states; vendor register Nigerian banks.

## Raw pattern counts (incl. tests)

NGN 3919 · ₦ 1757 · Naira 880 · kobo 320 · +234 314 · Nigeria 4379 ·
Africa/Lagos 332 · en-NG 1071 · LGA 236 · Paystack 1070 · Korapay 891 ·
server `=== 'NGN'`-style hard checks: 38.

## How the foundation addresses this

`server/config/markets/*.v1.js` carry currency, timezone, phone code, postcode
rules and VAT per market. Fixing items 1–10 means reading those (behind
`INTERNATIONAL_MARKETS_ENABLED`) instead of the literals above — never by
changing the Nigerian defaults in place.
