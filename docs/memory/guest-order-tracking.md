# Guest order tracking (CX audit leftover — item 12)

`/order-tracking` used to require sign-in, so a guest who checked out had no
way to track their order without creating an account. This adds an unauthenticated
guest lookup (reference + checkout contact), a guest tracking surface, and a
post-checkout handoff link. Delivered 2026-12-05; changes left uncommitted in
the working tree like the rest of the audit program.

## Server — POST /api/orders/track (public by design)

Route: `server/routes/order.routes.js` (before `router.use(protect)`); handler in
`server/controllers/order.controller.js` (`exports.trackGuestOrder`); logic in
`server/services/guestOrderTracking.js`. Allowlisted in
`server/__tests__/routeGuardCoverage.test.js` PUBLIC_ALLOWLIST with justification.

Contract:

```
POST /api/orders/track
{ "orderReference": "DH2605130001", "contact": "email OR phone used at checkout" }

200 { success: true, data: { order: {
  orderNumber, status, paymentStatus, currency, placedAt, note?,
  delivery: { method, etaDaysMin?, etaDaysMax?, zoneLabel? },
  destination: { city, state },
  items: [{ name, size?, quantity, priceAtPurchase, itemSubtotal }]
} } }
404 { success: false, message: "We couldn't find an order with those details. …" }  // ONE constant message
429 { success: false, message: "Too many tracking attempts. Please try again in a few minutes." }
400  express-validator messages
```

Security posture (self-reviewed, test-asserted in `server/__tests__/guestOrderTracking.test.js`):

- Requires BOTH reference and matching contact (email case-insensitive; phone
  normalised across `0803…` / `+234 803…`); contact is matched against the
  `shippingAddress.email/phone` written at checkout. Orders with no contact on
  file (POS walk-ins) can never match.
- Every failure — unknown reference, wrong contact, no contact on file, bare
  document id — returns the same constant 404 message. Bare Mongo ids are
  refused before any query, so `_id` space can't be walked.
- Strict hand-built projection: no cost/vendor internals (`costPrice`,
  `vendorPriceAtPurchase`, revenue shares), no tenant/product/subproduct ids,
  no address/contact/name PII, no payment references, no totals. `hold` (saved
  carts) and voided orders are excluded from the query.
- AuditLog entry per lookup (`GUEST_ORDER_TRACK`, actorRole `system`,
  result success/failure, ip, target order id on success) — never stores the
  submitted contact.
- Rate-limited 8/15min per IP, express-rate-limit local memory store (no Redis,
  per the standalone runtime agreement). POST, not GET — no contact in URLs.
  `Cache-Control: private, no-store` comes from the router-wide header at the
  top of order.routes.js.

## Storefront

- `src/components/Orders/GuestTracking.tsx` — guest form (rendered on
  `/order-tracking` only when signed out). Reference + "email or phone" fields,
  `inputMode` switches `tel`/`email` as the guest types, `noValidate` form with
  custom inline errors, `role=alert` error state, loading state, and a
  "Sign in for full order tracking" cross-sell that preserves the `?ref=`
  redirect. Deep link `?ref=DH…` prefills the reference only.
- `src/components/Orders/GuestTrackingResult.tsx` — guest status panel: status
  pill, fulfilment note, timeline, items with prices paid, destination
  city/state, ETA, payment state, sign-in cross-sell, "Track another order".
  Never shows address, contact or totals.
- `src/components/Orders/OrderProgress.tsx` — the five-step timeline extracted
  from the signed-in page so both surfaces share it (page.tsx now uses it too).
- `src/app/order-confirmation/page.tsx` — guest orders get a prominent
  "Track this order" link (hero + CTA row) to
  `/order-tracking?ref=<orderNumber>`; the checkout contact never rides in the
  URL. Signed-in customers keep "View All Orders".
- Signed-in `/order-tracking` behaviour is unchanged (order-number lookup,
  `?orderId=` deep links, shipment groups).

## Tests

- `server/__tests__/guestOrderTracking.test.js` (7 tests) runs the real route
  chain (limiter → validator → controller) with the Order/AuditLog models
  mocked: happy-path projection key set + leak scan, constant-failure parity,
  phone normalisation, bare-id refusal, no-contact orders, required fields,
  8-pass/9th-429 rate limit.
- `client/apps/platform/src/components/Orders/OrderTracking.test.tsx` (7) and
  `src/app/order-confirmation/page.test.tsx` (2) cover the guest form, deep
  link prefill, constant error, result panel, cross-sell and confirmation
  handoff. `vitest.shipments.setup.ts` added (same in-memory Storage polyfill
  as the shop env — jsdom ships no `localStorage` there either).

## Verification (2026-12-05)

- Server: guestOrderTracking 7/7 · routeGuardCoverage 4/4 · 104 + 120 across
  the other affected suites (orders/checkout/access/guard) — 0 failures.
- Client `platform`: shipments 19/19 · shop 191/191 · search 13/13 ·
  banner 19/19 · `type:check` clean · lint 0 errors (51 pre-existing warnings).
