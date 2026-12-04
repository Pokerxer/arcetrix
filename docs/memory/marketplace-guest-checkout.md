# Marketplace guest checkout

The cart page and drawer open `/checkout` without requiring sign-in. Guests use the existing contact, delivery and stock checks and pay by card or bank transfer through Korapay. Signed-in shoppers use the platform auth context for saved addresses, wallet and gift cards.

Payment initialization and verification accept a UUIDv4 checkout key in the existing `Idempotency-Key` header. Only Korapay accepts guest checkout keys. The payment claim stores a hash-derived guest identity in `guestCheckout`; account claims continue to use `user`. The raw key stays in the browser and off the gateway return URL. Order placement verifies the matching gateway receipt, totals and stock through the usual marketplace transaction. Guest orders have no user association and use the existing 24-hour browser-held proof for confirmation.

Korapay returns guests to the initiating browser origin when it matches the API's explicit origin allowlist. The configured storefront return URL is the fallback. The payment return stores pending data per gateway reference and supports earlier pending data in the legacy storage slot. It saves guest order proof before navigating to confirmation. Keep the original browser available for guest confirmation and payment recovery. The separate standalone Wyn City checkout uses its own session and routes.

See [checkout payment methods](checkout-payments-korapay-cod.md) for the signed-in payment flow.

Korapay redirect checkout accepts up to five metadata fields. The shared marketplace adapter sends the payment kind, buyer identifier, platform account and reference. Manual invoices and quotations use the fifth field for their binding. Customer name goes in the gateway's `customer` object, and the delivery phone stays in the order contact details.

If Kora rejected initialization, the original cart attempt can retry after Kora confirms that its reference has no charge. The API reclaims the same payment claim atomically. A pending charge or an inconclusive lookup still requires reconciliation.
