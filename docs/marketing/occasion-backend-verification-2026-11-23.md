# Backend verification during occasion marketing work

Command: `cd server && node --test '__tests__/*.test.js'`.

The restricted run had 289 failures, largely from local test servers being unable to bind.
The rerun with local ports enabled finished: 5,391 tests, 5,008 pass, 94 fail,
289 skipped. No backend code was changed in this occasion pass. This is not a green
backend suite. These failures need separate investigation; Mongo integration tests
require their explicit local replica-set test URL. Do not point them at production.

## server/__tests__/marketEnrollment.http.mongo.test.js

- market applications and immutable reviews enforce actual JWT tenant ownership and transactional audit
- versioned policy validates stable identities, dates, atomic audit and rejects competing revisions
- market revisions fail closed without indexes and rollback completely when audit storage fails
- resolved access and catalogue eligibility use latest immutable scope and preserve independent ERM
- applications preserve unexpired approvals while expired, pending and rejected scopes can reapply

## server/__tests__/marketplaceSales.mongo.test.js

- marketplace sales aggregate: correct source, correct exclusions, hook-driven updates

## server/__tests__/merchantSalesSummary.mongo.test.js

- merchant sales summary: own tenant, platform override, guards

## server/__tests__/occasionConversation.test.js

- production conversation repository pages after/before ascending, keeps the read mark forward-only and counts per-request customer unread

## server/__tests__/platformBeverageGate.mongo.test.js

- GET /api/products excludes approved+published retail-kind products
- GET /api/products/search excludes retail-kind products
- GET /api/products/featured excludes retail-kind products
- GET /api/products/new-arrivals excludes retail-kind products
- GET /api/products/trending excludes retail-kind products
- GET /api/products/bestsellers excludes retail-kind products
- GET /api/products/suggestions drops retail-kind matches
- GET /api/products/:id/related never returns retail-kind products
- GET /api/products/slugs and facet counts exclude retail-kind products
- GET /api/products/filter-options does not advertise retail-only brands
- searchProducts with the 'store' channel still lists retail-kind products for the tenant storefront
- GET /api/stores/:slug (tenant storefront) still lists retail-kind products
- retail product keeps its sellable shape outside the marketplace clause (regression guard)
- GET /api/products/slug/:slug gates retail-kind offers on the main-marketplace surface
- GET /api/products/slug/:slug with x-is-tenant-site keeps retail-kind detail sellable
- GET /api/products/slug/:slug still sells beverage detail on the main-marketplace surface
- productService.getProductBySlug gates retail-kind offers unless surface=tenant-site
- legacy retail TYPE mapping gates detail too (catalogKindForType path)
- getProductById (admin/product-id surface) still returns the retail product untouched

## server/__tests__/platformOpsMechanismsQueue.mongo.test.js

- mechanisms queue lists reservations with verbatim recorded issues and denies tenant roles
- readiness surfaces the mechanisms' unresolved reservation counts

## server/__tests__/platformOpsPolicyRegistry.mongo.test.js

- registry projects every mechanism fail-closed with zero records, verbatim wording and no content leak
- registry read is super_admin-only at route and service level

## server/__tests__/platformOpsPolicyRegistryRecorded.mongo.test.js

- recorded fixtures surface with whitelisted versions and zero-write registry reads
- readiness surfaces the mechanisms with verbatim gate orderings and unchanged gates

## server/__tests__/requestLogger.test.js

- development retains request diagnostics

## server/__tests__/routeGuardCoverage.test.js

- the allowlist has no stale entries

## server/__tests__/storeReviews.mongo.test.js

- seller ratings: public read, verified purchase, moderation, aggregate
- seller ratings: unknown slug and invalid payloads

## server/__tests__/subproductDetailStats.mongo.test.js

- detail response stamps sold units/revenue and purchased units from orders and POs

## server/__tests__/venueAdvances.mongo.test.js

- deposit is acceptance-bound, durable under unknown provider outcomes and verified exactly once
- accepted deposit policy holds capacity until its deadline and late paid conflicts remain visible
- late verified deposit after subscription lapse retains funds without reacquiring service

## server/__tests__/venueCapacity.http.mongo.test.js

- capacity routes require flag, fresh JWT tenant and manager configuration authority

## server/__tests__/venueCapacity.mongo.test.js

- capacity serializes overlapping physical and combined claims, expiry and safe amendments
- accepted request acquires capacity and cancellation releases it with owner privacy
- capacity-managed tables cannot be resized or deleted through legacy CRUD
- accepted arrival consumes its claim and replays one canonical visit

## server/__tests__/venueCatalogCosting.http.mongo.test.js

- real costing routes enforce JWT grants, foreign scope, no-store and fresh revocation

## server/__tests__/venueCatalogCostingJourney.mongo.test.js

- made-to-order service settles one canonical bill at actual ingredient cost and reports the same profit
- cost case resolution refuses unverified client cost claims
- automatic recovery cannot close a cost review as an unrelated invoice task

## server/__tests__/venueCatalogListsCorrections.http.mongo.test.js

- serving and production lists expose every owned row beyond the first hundred through bounded cursors
- original lot and receipt selectors provide independent complete cursor pages
- receipt selector does not label an unconverted foreign purchase as a known NGN cost
- ingredient profiles and distinct source candidates return cursor pages without missing or duplicate stock identities

## server/__tests__/venueChoiceIdentityCorrections.mongo.test.js

- historical separator-bearing accepted choices retain their fired line identity

## server/__tests__/venueCostEvidence.mongo.test.js

- cost evidence distinguishes unknown from proven zero and refuses wrong owned source
- opaque receipt ids cannot establish verified source cost
- actual-cost policy refuses incomplete physical uniqueness guards

## server/__tests__/venueCostIntegrity.mongo.test.js

- recipe stock issue rejects corrupt cumulative cost without changing stock
- cost evidence cannot attach one stock forms movement to another original lot
- original receipt revalidation rejects fractional minor money instead of rounding it
- public recipe availability rejects quantity and cost drift without exposing amounts

## server/__tests__/venueFinancialConsent.mongo.test.js

- financial consent pins owned booking version without creating a deposit obligation

## server/__tests__/venueFinancialPolicy.mongo.test.js

- reviewed financial policy tooling requires platform authority, previews without writes and preserves approved versions

## server/__tests__/venueFreshCostingGrantsCorrections.mongo.test.js

- new costing grants require persisted permission even for legacy owner records

## server/__tests__/venueIngredientProfiles.mongo.test.js

- ingredient profile authoring owns its stock identity and never infers allergens or cost

## server/__tests__/venueMinimum.mongo.test.js

- minimum financial line and capped advance reconcile on one canonical beverage bill (reserved refund 0)
- minimum financial line and capped advance reconcile on one canonical beverage bill (reserved refund 4000000)

## server/__tests__/venueMixedTender.mongo.test.js

- direct visit mixed tender preserves one bill and the bound drawer cash allocation

## server/__tests__/venueMoneyAuthority.http.mongo.test.js

- financial HTTP recovery preserves JWT tenant, receipt location and fresh owner permissions during feature pause

## server/__tests__/venueMoneyIndexes.mongo.test.js

- money index preparation previews legacy rows, preserves v1 uniqueness and replays safely

## server/__tests__/venuePayers.mongo.test.js

- payer reservations compete for one canonical balance and verified partial receipts settle once

## server/__tests__/venueProduction.mongo.test.js

- production actual yield transfers exact source cost, completes once and prepared serving never issues raw twice
- production shortage has no reservation, cancellation releases only owned inputs and zero output is explicit waste

## server/__tests__/venueReceiptValuation.mongo.test.js

- reviewed untouched lot links to an exact original receipt without client cost or historical posting
- foreign-currency purchase value cannot become NGN source cost without an approved conversion

## server/__tests__/venueRecipeIssue.mongo.test.js

- physical recipe issue scales the fired delta, conserves cost and replays once
- actual costing refuses legacy ledger claims as stock coverage
- recipe authoring retains owned stock mapping and stamps its reviewer on the server

## server/__tests__/venueRefunds.mongo.test.js

- refund review reserves bounded original funds, submits once and records only verified completion

## server/__tests__/venueSealedCostConservation.mongo.test.js

- sealed cost refuses a receipt lot depleted outside retained valuation and reservations
- public sealed availability refuses unexplained lot depletion without exposing private cost
- sealed cost conserves rounding across outstanding reservations and refuses a corrupt cost watermark

## server/__tests__/venueServiceChargeBilling.mongo.test.js

- approved service charge freezes one typed line, excluded from commission and minimum, counted once across payers

## server/__tests__/venueServingAvailability.mongo.test.js

- serving availability stays unavailable without reviewed physical configuration

## server/__tests__/venueTransferSnapshotsCorrections.mongo.test.js

- selected line move preserves accepted v2 snapshots and quantities in visit and held tab
- party consolidation keeps distinct accepted serving versions as separate rows
- moving a v2 priced-addon parent fails closed without an owned addon grouping
- party consolidation rejects a stale owner actor after persisted role demotion
- party consolidation appends incoming units instead of extending a fired survivor revision
- moving an independently selected priced-addon row fails closed without parent ownership

## server/__tests__/venueUsageVariance.mongo.test.js

- reviewed counts distinguish uncounted from zero and freeze stock watermark
- counts require original receipt and consistent remaining source quantity
- an archived listing cannot enter a new count or freeze a stale draft


## Failure causes observed

92 failures enter the Mongo helper and require its explicitly configured local
replica-set test URL. Two failures remain outside that prerequisite:

- `requestLogger.test.js`: development diagnostics mock lacks `res.once`.
- `routeGuardCoverage.test.js`: three banner click/conversion/impression entries
  are now guarded and remain in the unguarded-route allowlist.

No fixes to those separate workstreams were made during the occasion pass.
