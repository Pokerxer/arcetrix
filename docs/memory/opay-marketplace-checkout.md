# OPay marketplace checkout

The main storefront offers OPay Cashier for guest and signed-in Nigerian checkout and enables the option when the API reports it configured. The gateway creates payment in kobo and returns the browser to the same storefront with the payment reference. DrinksHarbour verifies the merchant-scoped payment status against the owned claim and rechecks the order total before allocating the receipt.

## Configuration

Set the following in the API environment. Use corresponding sandbox or live credentials from the OPay merchant dashboard.

| Variable | Value |
| --- | --- |
| `OPAY_MODE` | `sandbox` for test API or `live` for production |
| `OPAY_MERCHANT_ID` | OPay Checkout merchant ID |
| `OPAY_PUBLIC_KEY` | Cashier creation credential |
| `OPAY_PRIVATE_KEY` | Server-only credential for status requests and webhook verification |
| `OPAY_CALLBACK_URL` | Public HTTPS URL ending in `/api/payments/webhooks/opay` |

Use the callback URL in the OPay merchant settings. The API also sends it with each Cashier request. Set `FRONTEND_URL` to the storefront origin for preview environments. If market foundations are enabled, add `opay` with account `platform` to the approved Nigerian marketplace channel payment owners.

A successful callback verifies and records the receipt against the claim even if the browser has not returned. As with the existing hosted flow, creating the order requires the shopper to return with the checkout details saved in their browser. OPay refunds are handled separately from this checkout integration.

## Reference

- [Cashier creation](https://documentation.opaycheckout.com/cashier-create.html)
- [Payment status](https://documentation.opaycheckout.com/query-payment-status.html)
- [Callback signature](https://documentation.opaycheckout.com/callback-signature.html)
