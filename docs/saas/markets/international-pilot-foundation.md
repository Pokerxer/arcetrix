---
name: international-pilot-foundation
description: Design, decisions and workstream ownership for Arcetrix Core + DrinksHarbour international pilots (England, Milan, Zurich) on top of the Phase B country foundation
type: project
updated: 2026-12-16
status: draft-foundation-local-only
---
# International pilot foundation

Owner request 2026-12-16: let foreign businesses run Arcetrix Core in their own
currency/language/time zone, and let local licensed retailers sell on
DrinksHarbour to nearby eligible customers — one global platform, separate
local markets, never one worldwide stock pool. Nigeria must not change.

## What already existed (do not rebuild)

- Phase B country foundation: `CountryConfiguration` (ISO code, currency,
  locale, time zones, capabilities, readiness reviews, revisions),
  `MarketEnrollment`, `MarketCategoryPolicy`; flag `MARKET_FOUNDATIONS_ENABLED`.
  See `docs/superpowers/specs/RESUME-global-platform-phases.md`.
- Phase D merchant child orders, delivery settings, local dispatch, carrier
  integration (Shipbubble, disabled), allocated refunds.
- Nearest-seller ranking (`services/marketplaceProximity.js`) — distance only.
- `WarehouseBatch.quarantined` — the batch block used by recall.

## Decisions recorded on 2026-12-16 (owner's pilot model)

These **supersede** strategy §4 Phase G for the pilots (which assumed
multi-retailer Smart Cart and platform marketplace payments):

1. One retailer per order. No Smart Cart across retailers in the pilot.
2. Retailer-owned checkout: retailer's own payment account receives the money
   and the retailer handles refunds. DrinksHarbour charges a flat software fee
   (billed separately, Arcetrix subscription rails).
3. Disabled for pilots: shared checkout, split payouts, per-order commission,
   wallets, platform-held funds.
4. No cross-border alcohol shipment; no unattended alcohol handover.
5. No global alcohol enable switch — alcohol sale is a per-market setting.
6. US markets are per state only.
7. England (`GB-ENG`), Milan (`IT-MI`), Zurich (`CH-ZH`) are **draft**.

Legal difference between "redirect to retailer before cart" and "hosted order,
retailer paid directly": see `pilots/README.md`. Neither is assumed exempt.

## Shape added

```
server/config/markets/          one file per market version (NG.v1, GB-ENG.v1, IT-MI.v1, CH-ZH.v1)
server/services/markets/        pure rules + README.md (domain rules)
server/scripts/backfill-nigeria-market.js   reversible, dry-run by default
server/__tests__/markets.*.test.js
docs/saas/markets/pilots/       per-pilot legal/launch checklists
```

Flags (all off by default): `INTERNATIONAL_MARKETS_ENABLED`,
`INTERNATIONAL_MARKETS_ACTIVE` (comma list of market ids).

## Workstreams

| # | Workstream | Who did it this session | Output |
|---|---|---|---|
| 1 | Repo audit + market architecture | Lead (main agent) + read-only Explore audit agent | this file, `server/services/markets/` |
| 2 | Arcetrix tenant setup + billing | Lead | market assignment + backfill only; signup/POS/invoice UI NOT built |
| 3 | DrinksHarbour seller onboarding + checkout | Lead | approval, eligibility, handover, recall, disclosure rules (pure, not wired to routes) |
| 4 | Legal, tax, payment research | `agency-compliance` agent | `pilots/*.md` |
| 5 | QA + rollout | Lead | `markets.*.test.js`, Nigeria regression run |

## Not done yet (next releases, in order)

1. Wire `snapshotTerms()` into new Order/CustomerInvoice writes behind the flag.
2. `SellerApproval` model + admin review screen using `sellerApproval.js`.
3. Checkout: call `eligibleStores()` server-side and `checkoutDisclosure()`.
4. Arcetrix signup country/currency/time-zone step; localised POS/invoice.
5. Arcetrix end-to-end on a disposable DB (stock → sale → receipt → refund →
   sandbox subscription). Not run in this session.
