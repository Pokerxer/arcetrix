# Checkout reliability — payment availability, total integrity, delivery ETA, address prefill

Date: 2026-12-05 (audit item 10 — High, checkout/payment reliability)

## What changed and why

1. **Unavailable payment methods are hidden, never rendered disabled.**
   - `client/apps/platform/src/app/checkout/page.tsx` — `PAYMENT_METHODS` now lists only
     completable methods (wallet, gift_card, bank_transfer, opay). `card` (Stripe, no key in
     this environment), `paystack` and `cash_on_delivery` ("Coming soon" per
     `docs/memory/checkout-payments-korapay-cod.md`) are no longer rendered at all — a visible
     but uncompletable method was a broken-payment-attempt trap. To re-enable a method:
     re-add its tile; the server paths still exist (Stripe initialise, COD order creation).
   - OPay is gated by a **tri-state availability probe** (`checking` → `enabled`/`disabled`
     from `GET /api/payments/opay/availability`, `server/controllers/opayCheckout.controller.js`
     `availability` → `opay.enabled()`). It renders **only** when `enabled`; while the probe is
     pending or when the gateway is off, no OPay tile appears (previously it rendered disabled
     with "OPay is currently unavailable").

2. **Total integrity — server verifies the amount before any money moves.**
   - New `server/services/checkoutAmountGuard.js`: `verifyCheckoutAmount({ items, couponCode,
     shipping, shippingFee, shippingInfo, amount, user })` re-resolves the checkout total from
     server-authoritative inputs **using the same services the order write uses** —
     `cart.service.validateCartItems(items, { checkout: true })` for per-line pricing/stock,
     `Coupon.canBeUsedBy` + `calculateDiscount` for the discount, `calculateShipping` +
     `resolveFirstOrderPerk` for the delivery floor/waiver — then requires the charge amount to
     match the resolved total **exactly to the kobo** (the order write's evidence check is
     exact, so a loose guard tolerance would only move the failure to after the charge).
   - Wired into all four storefront payment-initiation endpoints, guarded by presence of
     `checkout` in the body (backward compatible):
     - `server/controllers/opayCheckout.controller.js` `initialize`
     - `server/controllers/payment.controller.js` `initializeKorapayPayment`
     - `server/controllers/wallet.controller.js` `payWithWallet` (before the debit)
     - `server/controllers/giftcard.controller.js` `payWithGiftCard` (before the debit)
   - The checkout page sends the item list + coupon + `{state, lga, coordinates?}` + displayed fee +
     `shippingInfo.baseFee` with every payment init (`buildCheckoutContext()`), so a stale cart
     or stale quote now fails **before** the charge instead of stranding a captured payment at
     the order write ("Payment amount or currency does not match order").
   - The quote query, payment and saved order reuse the same destination. Road quotes require the
     map pin at payment initialization so the guard can recompute the fee. A
     `CHECKOUT_DELIVERY_QUOTE_CHANGED` response refreshes the quote and waits for the customer
     to confirm the new total before starting payment again.
   - Client subtotal now rounds each line the way the order write rounds `itemSubtotal`
     (per-line `Math.round(v*100)/100` before summing), so an honest checkout matches exactly.
   - Tests: `server/__tests__/checkoutAmountGuard.test.js` (12 tests, mocked services).

3. **Pay button locked until the delivery fee is resolved.**
   - `deliveryFeeResolved = !!shippingRate && hasCurrentShippingQuote && !shippingLoading`.
     The pay button is disabled until then, with an explanation in the button label
     ("Calculating delivery…" / "Confirm delivery to continue" / "Delivery quote unavailable")
     and a supporting line under it. Failed quotes have a visible error + retry in the delivery
     card and the Delivery row (new `shippingQuoteFailed` state — previously a failed quote left
     the button enabled on a pre-quote total or silently stuck).

4. **Expected delivery date above the pay button.**
   - New `client/apps/platform/src/components/Checkout/DeliveryEta.tsx`: business-day date
     range from the quote's `deliveryDaysMin/Max` (e.g. "Estimated delivery Wed 10 – Fri 12
     Dec"), falling back to the published timing copy (`lib/deliveryCopy.ts`) when the quote
     carries no day estimate. Rendered in the order summary once the quote is resolved.

5. **Address friction reduced.**
   - Guest draft (`client/apps/platform/src/lib/guestAddress.ts`, key `dh_guest_checkout_v1`):
     the first entry saves address/state/LGA/zip/contact + map coordinates to localStorage as
     the guest types; the next guest checkout restores them (skipped when entering gift
     checkout). Signed-in customers keep server-side saved addresses.
   - Autocomplete/map picks now cascade into the LGA dropdown when the geocoded `city` matches
     a delivery LGA for the chosen state (was intentionally left unset before). A restored
     draft LGA is auto-picked the same way once the LGA list loads (`draftLgaRef`).

6. **Trust copy is concrete.**
   - New `client/apps/platform/src/components/Checkout/CheckoutTrustPolicy.tsx` replaces the
     generic "Easy Returns" badge: authenticity guarantee (link `/authenticity-guarantee`) and
     the real returns terms from `/returns` — damaged/incorrect/tampered product → replacement
     or full refund, report within 7 days of delivery (transit damage 24 h) via
     `/contact?subject=returns` or WhatsApp, free pickup, refund in 3–5 business days.

7. **First-order benefit condition stated at the point of claim.**
   - `FirstOrderPerkBanner` now renders for guests on checkout **even after state + LGA are
     chosen** (`!isAuthenticated` added to the condition). The banner itself already states the
     condition from the server probe (`not_signed_in` → "Sign in or create an account to claim
     it on orders over ₦50,000" + sign-in CTA); previously the message vanished exactly when
     the waiver would have applied.

## Integration points

**2026-12-05 update (delivery-engine integration):** Marketplace checkout outside the FCT requests its quote through `POST /api/shipping/estimate?checkout=true` and can now choose between the options the quote returns (`DeliveryOptionPicker` renders doorstep vs park collection; pickup stays an estimate row until the rate table confirms carrier pickup points). Both `checkoutAmountGuard` and the order controller reprice the **chosen** option against the cart lines through `getParcelCheckoutRate` — now the single shared pipeline, which also applies the legacy zone floor as a minimum (`applyLegacyZoneFloor`). Flow scoping moved server-side (`services/delivery/parcelFlow.js`): a tenant-scoped request (`x-tenant-slug`/`x-is-tenant-site`) keeps legacy zone pricing even when the body declares `source: 'parcel'`, and the guard + order write gate identically — the payment-init controllers pass `req` into the guard for this. See [interstate delivery pricing](interstate-delivery-pricing.md). The notes below describe the earlier zone-based checkout path.

- The other agent's public pre-checkout delivery estimate service exists at
  `server/services/delivery/estimate.service.js` (no route yet at the time of writing). The
  checkout still quotes through `GET /api/shipping/calculate` (existing interface); when the
  estimate route lands, it is a pre-checkout surface (cart/product pages) — the checkout's
  server-confirmed quote and the amount guard stay on `/api/shipping/calculate` + the guard.
- `checkoutAmountGuard` mirrors order.controller's fee logic (floor via zone table +
  `DISTANCE_MIN_FEE`, waiver via `resolveFirstOrderPerk`, honouring a claimed waiver from
  `shippingInfo.baseFee` − `shippingFee`). If order.controller's delivery-fee logic changes,
  the guard must change with it — both blocks cite each other.

## Verification

- `client/apps/platform`: `npm run type:check` — no errors in changed files (remaining
  errors were other agents' in-progress uncommitted work in `Shop/*` and
  `commerce-core/advertised-price.ts`); `npm run lint` — 0 errors, only pre-existing warnings.
- `cd server`: focused suites green (opayCheckout, guestMarketplaceCheckout, firstOrderPerk,
  couponCheckoutValidation, giftCheckout.validation, wallet/gift-card/adWallet/redeem) and the
  new `checkoutAmountGuard.test.js` 12/12. Full suite with the CI replica-set env vars — see
  the run log noted in the session; failures limited to suites needing their own harness envs
  when run without them.

## Gotchas

- The guard runs `cart.service.validateCartItems(..., { checkout: true })` per payment
  initialisation — one extra checkout-warehouse check per attempt, deliberate (the charge must
  not go out on stock the server cannot fulfil).
- Wallet/gift-card debits still happen before the order write (existing design); the guard
  makes the debit amount provable, but a coupon-eligibility race between debit and order
  write remains theoretically possible (unchanged architecture).
- Guest draft restores are additive: only non-empty draft fields overwrite; the gift toggle
  clears fields without saving an empty draft over a good one.
