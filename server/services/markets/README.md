# server/services/markets — international pilot foundation

Pure, dependency-free rules for selling in more than one market. Nothing here
reads the database or the network, so every rule is unit-tested in
`server/__tests__/markets.*.test.js`. Callers (checkout, onboarding, admin)
pass records in and persist what comes out.

This sits **beside** the Phase B country foundation (`server/services/country/`,
`CountryConfiguration`, `MarketEnrollment`, `MarketCategoryPolicy`), it does not
replace it. Country configuration answers "is this country reviewed and active";
this folder answers "what are the exact terms of market X version N, may this
retailer sell here, and which store may serve this address".

Design and decisions: `docs/saas/markets/international-pilot-foundation.md`.

## Rules

1. **Market definitions are files.** `server/config/markets/<ID>.v<N>.js`, one
   file per version. Never edit a published version; add `v<N+1>`. Orders and
   invoices store `marketTerms` (id + version + hash) from `snapshotTerms()`.
2. **Four things stay separate:** business country (where the tenant is
   registered), billing country (who pays the software fee), fulfilment
   location (the dispatch premises) and delivery destination. Never infer one
   from another.
3. **Money is integer minor units plus an ISO 4217 code.** `money.js` refuses to
   add or compare different currencies. No FX conversion happens here.
4. **Flags are off by default.** `INTERNATIONAL_MARKETS_ENABLED=true` turns on
   the new code paths. A market is live only if its file says
   `status: 'active'` **and** its id is in `INTERNATIONAL_MARKETS_ACTIVE`.
   There is **no global alcohol switch**: alcohol sale is per market file.
5. **Nigeria is unchanged.** `NG.v1` describes today's defaults so they can be
   snapshotted; it changes no behaviour. With the flag off every function
   returns the legacy answer.
6. **Unverified compliance is never shown as compliant.** `compliance.*` fields
   in draft markets are `unverified`/`unsupported`; `assertCompliantClaim()`
   throws if UI tries to label them otherwise.
7. **Pilot limits are code, not convention:** one retailer per order, no
   cross-border alcohol, no unattended alcohol handover, retailer-owned
   checkout, platform never holds funds.
8. **Callers go through `tenantMarket.js`.** Never read `marketAssignment` directly:
   `tenantMarketContext()` / `isLedgerCurrency()` return the legacy answer with no
   DB read while the flag is off. Arcetrix (ERM) for a draft market needs only
   flag + allowlist; the marketplace additionally needs an active, verified file.
9. **USA is state by state.** There is no `US` market file and there must
   never be one; add `US-<STATE>` files individually.
10. **Storefront market = `storefront.js`.** The shopper's choice arrives as `x-dh-market`
   (`middleware/storefrontMarket.middleware.js`, product + store routes) and is resolved
   against the listed markets (`registry.isLive`, or a local-DB-only preview via
   `INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW`). Public queries add
   `marketTenantMatch(req.storefrontMarket)`; NG matches tenants with no assignment, so
   Nigeria's listings are unchanged. Admin/internal callers pass no market and are never
   scoped. This is separate from Phase B's `x-market-code` (country category policy).

## Files

| File | One job |
|---|---|
| `registry.js` | Load + validate market files, resolve by id/version/address, snapshot terms |
| `money.js` | Exact minor-unit money with explicit currency |
| `address.js` | Address + postcode validation per market |
| `flags.js` | Feature-flag reads (env only) |
| `sellerApproval.js` | Permission-to-sell readiness, evidence and expiry |
| `eligibility.js` | Which stores may serve a delivery address, and in what order |
| `handover.js` | Delivery handover incl. failed age check → return to store |
| `recall.js` | Block recalled batches, find affected orders |
| `checkoutDisclosure.js` | Legal seller / total / delivery / refund statement |
| `tenantMarket.js` | Is this tenant on market terms? Ledger currency, terms snapshot (the ONE switch callers use) |
| `storefront.js` | Which markets a shopper may pick, resolve `x-dh-market`, the retailer clause per market |

11. **Display exchange rates.** `fxRates.js` fetches live NGN-base rates from open.er-api.com
    (no key, daily), caches them 12 h in memory and keeps the last good set on failure. Only
    `/api/storefront-markets` calls it, and only when a non-Nigerian market is listed — Nigeria
    alone never makes an outside request. Rates are for DISPLAY only; nothing is charged in a
    converted amount. No rate → the storefront shows the amount in its own currency.
