# Resume — tenant labels and product rename aliases

Session: 2026-11-21–2026-11-22 (Africa/Lagos).
Status: Tasks 9–14 complete, with the existing server fixture failures documented.
The complete feature is in the working tree. Four required implementation files
remain uncommitted by policy; review and commit them with the user's in-flight
work before shipping. No branch/worktree was created, and nothing was pushed.

## Contract

`Product.name` remains the canonical marketplace/storefront name. Tenant-facing
listing list/detail surfaces use `tenantLabel?.trim() || product?.name`.
`SubProduct.tenantLabel` belongs to the tenant; platform admins do not edit it.
Explicit null and blank input clear the override, following current and future
platform names. An absent update field preserves the existing override.

Creation captures the typed name automatically. The editable label is shown only
for existing listings: creation intentionally derives the initial label from the
submitted product name. The existing create-to-edit redirect makes it editable
next. The pending-product queue preserves and displays the original submitted
name when it differs from the canonical name.

`Product.submittedName` is read-only provenance. Automatic append-only
`nameAliases` history retains old names, with the documented rename-back
exception removing an alias equal to the current name. Catalogue matching tries
the exact current name first, then aliases/submitted names under the same tenant
visibility scope. Single, bulk, and approval rename paths retain aliases.
`PRODUCT_RENAME` audit records before/after identity. Decision notifications
preserve the tenant's submitted identity. No backfill or new runtime dependency.

## Commits

Tasks 1–8 predate this continuation; Tasks 9–13 and the parser fix were committed
with exact allowlists. Task 14 commits only this resume and the new memory note.

```text
77d10b09 feat(catalogue): nameAliases capture helper for product renames
a5c884b6 feat(catalogue): submittedName/nameAliases on Product, tenantLabel on SubProduct
e9eb16c7 feat(catalogue): capture submittedName + tenantLabel at tenant submission
14bb9aec feat(catalogue): link-by-name resolves renamed products via nameAliases/submittedName
d36e849c feat(catalogue): capture rename aliases + PRODUCT_RENAME audit on product update
e0865fee fix(catalogue): bulk product renames capture aliases and regenerate slugs
d9028e4e feat(catalogue): approval keeps submittedName findable via nameAliases
79bc313d feat(catalogue): rename-aware product decision notifications
25c57601 test(catalogue): verify tenant listing label updates and reset
68ec7477 feat(catalogue): thread tenantLabel and submittedName through admin types
b78d638d feat(catalogue): tenant list shows label and platform name switch
441605a6 feat(catalogue): listing label in details header and tenant overrides editor
970aa394 feat(catalogue): pending queue shows the tenant-submitted product name
7acc95a1 fix(catalogue): retain submitted names in pending product responses
```

## Implementation files

Committed feature paths (Tasks 1–13):

```text
client/apps/admin/src/app/shared/ecommerce/product/pending-queue/columns.tsx
client/apps/admin/src/app/shared/ecommerce/product/pending-queue/pending-queue.test.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/form-utils.ts
client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/tenant-overrides.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/product-details-summary.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/product-details.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/columns.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCard.test.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCard.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCardCompact.tsx
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/filtering.test.ts
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/filtering.ts
client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/table.tsx
client/apps/admin/src/services/product.service.ts
client/apps/admin/src/services/subproduct.service.ts
client/apps/admin/src/utils/format-zod-errors.ts
client/apps/admin/src/validators/sub-product.schema.ts
server/__tests__/nameAliases.test.js
server/__tests__/productDecisionMessage.test.js
server/__tests__/productNameProvenance.model.test.js
server/__tests__/productRenameAliases.test.js
server/__tests__/productRenameAudit.test.js
server/__tests__/subproductCatalogueAlias.test.js
server/__tests__/subproductCatalogueLink.test.js
server/__tests__/subproductTenantLabel.test.js
server/__tests__/subproductTenantLabelUpdate.test.js
server/controllers/product.controller.js
server/models/Product.js
server/models/SubProduct.js
server/services/notification.service.js
server/utils/nameAliases.js
```

Required uncommitted implementation paths:

```text
server/services/product.service.js
server/services/subproduct.service.js
client/apps/admin/src/utils/transformers/subProduct.transformer.ts
client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/index.tsx
```

The first three files already contained user changes at handoff. Their feature
hunks implement provenance, alias matching/capture, update/clear handling,
lightweight-list label selection, and form transformation. The fourth file is a
minimal import/render caller required to make the label editor reachable; it was
initially clean but is outside Task 12's commit allowlist, so remains uncommitted.
The plan checkboxes/evidence also remain uncommitted. Existing user memory notes,
concurrent agency skill additions, and other user work are untouched.

## Rulings and reviewed integration fixes

1. Task 9's query-aware, chainable model mocks replace the plan's unconditional
   mock so tenant isolation and the real populated refetch are tested. Added
   200-character rejection coverage. Production semantics follow the plan.
2. Task 10's transformer locations were reversed in the plan. Apply by function:
   outgoing `transformFormData` trims blank to null; incoming
   `transformBackendToForm` preserves `sp.tenantLabel ?? null`. Following the
   reversed locations would break nullable override semantics.
3. Task 11 search also covers product chips: pressing Enter converts the search
   text to a chip. Omitting label matching there made matching rows disappear.
4. Task 12's legacy overrides panel is not mounted by the current editor. Export
   a focused `TenantListingLabel` there and render it in the active caller. Use
   real nested form paths and dirty/validation tracking. Without the protected
   caller edit, the new editor is unreachable.
5. Task 12 review caught create-mode edits being discarded by automatic creation
   defaults. The actual form now renders this control only when `isEditMode`.
   Creation behavior is preserved; users edit or clear after creation.
6. Task 13 review caught the pending-product Zod response parser stripping
   `submittedName`. Fix `7acc95a1` preserves it in schema and transform, including
   null and legacy absence. DTO-only or mocked-UI tests would miss this failure.
7. Task 11's lightweight private list projection omitted `tenantLabel` even though
   the UI and client reader supported it. The protected service now adds it to
   `SUBPRODUCT_LIST_FIELDS` selection; the shared field helper is unchanged.
8. Temporary behavioral/service tests were used where the exact commit policy
   supplied no test-file allowance. Their snapshots and RED/GREEN logs are in
   `/tmp/drinksharbour-label-verification/`; they were removed from the repository
   after verification. Persistent planned tests and their extensions are committed.

Fresh task reviews were performed sequentially. Tasks 9/10/11 passed. Important
findings from Tasks 12/13 were fixed before proceeding. Parent reruns passed:
Task 9 8/8, Task 11 list 64/64, details neighbors 9/9, product service plus pending
queue 30/30, and server read-speed/create/update checks 11/11. Temporary tests
proved additional RED→GREEN paths: parser 20/20 combined; editor 13/13 then actual
form review-fix 11/11; lightweight list projection 12/12 combined. Task 10's plan
is edits→typecheck and has no initial RED step; no RED evidence is claimed for
that type-only step. Task 14 is verification/documentation, not new behavior.

## Full verification

Full output and exact exit codes: `/tmp/drinksharbour-label-verification/task14-*`.
The original Task 14 worker hit a usage limit after the final server run; the
parent completed the full admin run, typecheck, documentation and review.
All six implementation/fix commits were checked against their exact allowlists.
Authoritative checks use `.nvmrc` Node 22.23.1. On this host,
`PATH="/usr/local/bin:$PATH"` selects the pinned runtime instead of the shadowing
Node 26 binary. Checks run sequentially to avoid baseline contention.

- Pinned-runtime server suite: exit 1; 5,349 tests, 4,969 passed, 92 failed,
  288 skipped (178.25 seconds). Every failure is the missing test-URI assertion.
  Command from `server`: `PATH=/usr/local/bin:$PATH node --test '__tests__/*.test.js'`.
- Diagnostic Node 26 server run: exit 1; 5,349 tests, 4,969 passed, 92 failed,
  288 skipped. It reproduced the baseline Mongo URI failures. The Node 26 admin
  run was interrupted (exit 130) after native `localStorage` incompatibilities;
  it is not the final full-suite result. No application/test patch was made for
  the host-runtime issue.
- Full admin suite: exit 0; 608 files, 4,118 tests passed (460.20 seconds).
  Command: `PATH=/usr/local/bin:$PATH npx vitest run` from `client/apps/admin`.
- Admin typecheck: exit 0, no compiler errors. Command from `client/apps/admin`:
  `PATH=/usr/local/bin:$PATH ./node_modules/.bin/tsc --noEmit`.
  The `npx --no-install tsc --noEmit` wrapper failed with `ENOTFOUND` while looking
  up `https://registry.npmjs.org/tsc`; the installed compiler needed no download.

The server suite is **not green**. All 92 failures are the same missing disposable
MongoDB test-URI assertion, matching the parent baseline exactly. Every failure
block was checked for `actual: ''` and required port `29127`. The fixture fails
before the database-backed scenarios run; no fixture/configuration was changed.
`server/README.md` documents disposable replicas and the supported test command.
Existing unrelated failures are documented under the handoff's explicit allowance.

Common server failure, verbatim:

```text
The input did not match the regular expression /^mongodb:\/\/127\.0\.0\.1:29127\/drinks_venue_test_[\w]+\?replicaSet=venuePhase0$/. Input:

''
```

All failed test locations and names, verbatim from the final reporter:

```text
__tests__/marketEnrollment.http.mongo.test.js:4:1 — market applications and immutable reviews enforce actual JWT tenant ownership and transactional audit
__tests__/marketEnrollment.http.mongo.test.js:48:1 — versioned policy validates stable identities, dates, atomic audit and rejects competing revisions
__tests__/marketEnrollment.http.mongo.test.js:68:1 — market revisions fail closed without indexes and rollback completely when audit storage fails
__tests__/marketEnrollment.http.mongo.test.js:90:1 — resolved access and catalogue eligibility use latest immutable scope and preserve independent ERM
__tests__/marketEnrollment.http.mongo.test.js:119:1 — applications preserve unexpired approvals while expired, pending and rejected scopes can reapply
__tests__/marketplaceSales.mongo.test.js:56:1 — marketplace sales aggregate: correct source, correct exclusions, hook-driven updates
__tests__/merchantSalesSummary.mongo.test.js:56:1 — merchant sales summary: own tenant, platform override, guards
__tests__/occasionConversation.test.js:74:1 — production conversation repository pages after/before ascending, keeps the read mark forward-only and counts per-request customer unread
__tests__/platformBeverageGate.mongo.test.js:192:1 — GET /api/products excludes approved+published retail-kind products
__tests__/platformBeverageGate.mongo.test.js:204:1 — GET /api/products/search excludes retail-kind products
__tests__/platformBeverageGate.mongo.test.js:217:3 — GET /api/products/featured excludes retail-kind products
__tests__/platformBeverageGate.mongo.test.js:217:3 — GET /api/products/new-arrivals excludes retail-kind products
__tests__/platformBeverageGate.mongo.test.js:217:3 — GET /api/products/trending excludes retail-kind products
__tests__/platformBeverageGate.mongo.test.js:217:3 — GET /api/products/bestsellers excludes retail-kind products
__tests__/platformBeverageGate.mongo.test.js:231:1 — GET /api/products/suggestions drops retail-kind matches
__tests__/platformBeverageGate.mongo.test.js:250:1 — GET /api/products/:id/related never returns retail-kind products
__tests__/platformBeverageGate.mongo.test.js:265:1 — GET /api/products/slugs and facet counts exclude retail-kind products
__tests__/platformBeverageGate.mongo.test.js:279:1 — GET /api/products/filter-options does not advertise retail-only brands
__tests__/platformBeverageGate.mongo.test.js:295:1 — searchProducts with the 'store' channel still lists retail-kind products for the tenant storefront
__tests__/platformBeverageGate.mongo.test.js:309:1 — GET /api/stores/:slug (tenant storefront) still lists retail-kind products
__tests__/platformBeverageGate.mongo.test.js:323:1 — retail product keeps its sellable shape outside the marketplace clause (regression guard)
__tests__/platformBeverageGate.mongo.test.js:341:1 — GET /api/products/slug/:slug gates retail-kind offers on the main-marketplace surface
__tests__/platformBeverageGate.mongo.test.js:355:1 — GET /api/products/slug/:slug with x-is-tenant-site keeps retail-kind detail sellable
__tests__/platformBeverageGate.mongo.test.js:373:1 — GET /api/products/slug/:slug still sells beverage detail on the main-marketplace surface
__tests__/platformBeverageGate.mongo.test.js:388:1 — productService.getProductBySlug gates retail-kind offers unless surface=tenant-site
__tests__/platformBeverageGate.mongo.test.js:406:1 — legacy retail TYPE mapping gates detail too (catalogKindForType path)
__tests__/platformBeverageGate.mongo.test.js:443:1 — getProductById (admin/product-id surface) still returns the retail product untouched
__tests__/platformOpsMechanismsQueue.mongo.test.js:206:1 — mechanisms queue lists reservations with verbatim recorded issues and denies tenant roles
__tests__/platformOpsMechanismsQueue.mongo.test.js:284:1 — readiness surfaces the mechanisms' unresolved reservation counts
__tests__/platformOpsPolicyRegistry.mongo.test.js:107:1 — registry projects every mechanism fail-closed with zero records, verbatim wording and no content leak
__tests__/platformOpsPolicyRegistry.mongo.test.js:171:1 — registry read is super_admin-only at route and service level
__tests__/platformOpsPolicyRegistryRecorded.mongo.test.js:157:1 — recorded fixtures surface with whitelisted versions and zero-write registry reads
__tests__/platformOpsPolicyRegistryRecorded.mongo.test.js:234:1 — readiness surfaces the mechanisms with verbatim gate orderings and unchanged gates
__tests__/storeReviews.mongo.test.js:71:1 — seller ratings: public read, verified purchase, moderation, aggregate
__tests__/storeReviews.mongo.test.js:166:1 — seller ratings: unknown slug and invalid payloads
__tests__/subproductDetailStats.mongo.test.js:28:1 — detail response stamps sold units/revenue and purchased units from orders and POs
__tests__/venueAdvances.mongo.test.js:4:1 — deposit is acceptance-bound, durable under unknown provider outcomes and verified exactly once
__tests__/venueAdvances.mongo.test.js:56:1 — accepted deposit policy holds capacity until its deadline and late paid conflicts remain visible
__tests__/venueAdvances.mongo.test.js:81:1 — late verified deposit after subscription lapse retains funds without reacquiring service
__tests__/venueCapacity.http.mongo.test.js:4:1 — capacity routes require flag, fresh JWT tenant and manager configuration authority
__tests__/venueCapacity.mongo.test.js:8:1 — capacity serializes overlapping physical and combined claims, expiry and safe amendments
__tests__/venueCapacity.mongo.test.js:52:1 — accepted request acquires capacity and cancellation releases it with owner privacy
__tests__/venueCapacity.mongo.test.js:80:1 — capacity-managed tables cannot be resized or deleted through legacy CRUD
__tests__/venueCapacity.mongo.test.js:93:1 — accepted arrival consumes its claim and replays one canonical visit
__tests__/venueCatalogCosting.http.mongo.test.js:3:1 — real costing routes enforce JWT grants, foreign scope, no-store and fresh revocation
__tests__/venueCatalogCostingJourney.mongo.test.js:3:1 — made-to-order service settles one canonical bill at actual ingredient cost and reports the same profit
__tests__/venueCatalogCostingJourney.mongo.test.js:40:1 — cost case resolution refuses unverified client cost claims
__tests__/venueCatalogCostingJourney.mongo.test.js:45:1 — automatic recovery cannot close a cost review as an unrelated invoice task
__tests__/venueCatalogListsCorrections.http.mongo.test.js:33:1 — serving and production lists expose every owned row beyond the first hundred through bounded cursors
__tests__/venueCatalogListsCorrections.http.mongo.test.js:63:1 — original lot and receipt selectors provide independent complete cursor pages
__tests__/venueCatalogListsCorrections.http.mongo.test.js:92:1 — receipt selector does not label an unconverted foreign purchase as a known NGN cost
__tests__/venueCatalogListsCorrections.http.mongo.test.js:109:1 — ingredient profiles and distinct source candidates return cursor pages without missing or duplicate stock identities
__tests__/venueChoiceIdentityCorrections.mongo.test.js:6:1 — historical separator-bearing accepted choices retain their fired line identity
__tests__/venueCostEvidence.mongo.test.js:4:1 — cost evidence distinguishes unknown from proven zero and refuses wrong owned source
__tests__/venueCostEvidence.mongo.test.js:23:1 — opaque receipt ids cannot establish verified source cost
__tests__/venueCostEvidence.mongo.test.js:29:1 — actual-cost policy refuses incomplete physical uniqueness guards
__tests__/venueCostIntegrity.mongo.test.js:26:1 — recipe stock issue rejects corrupt cumulative cost without changing stock
__tests__/venueCostIntegrity.mongo.test.js:48:1 — cost evidence cannot attach one stock forms movement to another original lot
__tests__/venueCostIntegrity.mongo.test.js:75:1 — original receipt revalidation rejects fractional minor money instead of rounding it
__tests__/venueCostIntegrity.mongo.test.js:87:1 — public recipe availability rejects quantity and cost drift without exposing amounts
__tests__/venueFinancialConsent.mongo.test.js:4:1 — financial consent pins owned booking version without creating a deposit obligation
__tests__/venueFinancialPolicy.mongo.test.js:4:1 — reviewed financial policy tooling requires platform authority, previews without writes and preserves approved versions
__tests__/venueFreshCostingGrantsCorrections.mongo.test.js:5:1 — new costing grants require persisted permission even for legacy owner records
__tests__/venueIngredientProfiles.mongo.test.js:3:1 — ingredient profile authoring owns its stock identity and never infers allergens or cost
__tests__/venueMinimum.mongo.test.js:4:40 — minimum financial line and capped advance reconcile on one canonical beverage bill (reserved refund 0)
__tests__/venueMinimum.mongo.test.js:4:40 — minimum financial line and capped advance reconcile on one canonical beverage bill (reserved refund 4000000)
__tests__/venueMixedTender.mongo.test.js:4:1 — direct visit mixed tender preserves one bill and the bound drawer cash allocation
__tests__/venueMoneyAuthority.http.mongo.test.js:4:1 — financial HTTP recovery preserves JWT tenant, receipt location and fresh owner permissions during feature pause
__tests__/venueMoneyIndexes.mongo.test.js:4:1 — money index preparation previews legacy rows, preserves v1 uniqueness and replays safely
__tests__/venuePayers.mongo.test.js:4:1 — payer reservations compete for one canonical balance and verified partial receipts settle once
__tests__/venueProduction.mongo.test.js:27:1 — production actual yield transfers exact source cost, completes once and prepared serving never issues raw twice
__tests__/venueProduction.mongo.test.js:47:1 — production shortage has no reservation, cancellation releases only owned inputs and zero output is explicit waste
__tests__/venueReceiptValuation.mongo.test.js:3:1 — reviewed untouched lot links to an exact original receipt without client cost or historical posting
__tests__/venueReceiptValuation.mongo.test.js:10:1 — foreign-currency purchase value cannot become NGN source cost without an approved conversion
__tests__/venueRecipeIssue.mongo.test.js:5:1 — physical recipe issue scales the fired delta, conserves cost and replays once
__tests__/venueRecipeIssue.mongo.test.js:51:1 — actual costing refuses legacy ledger claims as stock coverage
__tests__/venueRecipeIssue.mongo.test.js:60:1 — recipe authoring retains owned stock mapping and stamps its reviewer on the server
__tests__/venueRefunds.mongo.test.js:4:1 — refund review reserves bounded original funds, submits once and records only verified completion
__tests__/venueSealedCostConservation.mongo.test.js:37:1 — sealed cost refuses a receipt lot depleted outside retained valuation and reservations
__tests__/venueSealedCostConservation.mongo.test.js:44:1 — public sealed availability refuses unexplained lot depletion without exposing private cost
__tests__/venueSealedCostConservation.mongo.test.js:72:1 — sealed cost conserves rounding across outstanding reservations and refuses a corrupt cost watermark
__tests__/venueServiceChargeBilling.mongo.test.js:7:1 — approved service charge freezes one typed line, excluded from commission and minimum, counted once across payers
__tests__/venueServingAvailability.mongo.test.js:4:1 — serving availability stays unavailable without reviewed physical configuration
__tests__/venueTransferSnapshotsCorrections.mongo.test.js:28:1 — selected line move preserves accepted v2 snapshots and quantities in visit and held tab
__tests__/venueTransferSnapshotsCorrections.mongo.test.js:40:1 — party consolidation keeps distinct accepted serving versions as separate rows
__tests__/venueTransferSnapshotsCorrections.mongo.test.js:52:1 — moving a v2 priced-addon parent fails closed without an owned addon grouping
__tests__/venueTransferSnapshotsCorrections.mongo.test.js:61:1 — party consolidation rejects a stale owner actor after persisted role demotion
__tests__/venueTransferSnapshotsCorrections.mongo.test.js:70:1 — party consolidation appends incoming units instead of extending a fired survivor revision
__tests__/venueTransferSnapshotsCorrections.mongo.test.js:80:1 — moving an independently selected priced-addon row fails closed without parent ownership
__tests__/venueUsageVariance.mongo.test.js:4:1 — reviewed counts distinguish uncounted from zero and freeze stock watermark
__tests__/venueUsageVariance.mongo.test.js:24:1 — counts require original receipt and consistent remaining source quantity
__tests__/venueUsageVariance.mongo.test.js:35:1 — an archived listing cannot enter a new count or freeze a stale draft
```

## Exact remaining working-tree inventory

Snapshot dated 2026-11-22 (Africa/Lagos): 241 uncommitted paths, excluding
only this resume and its committed memory note. Concurrent user work can change
the list after capture; the final report provides a fresh inventory file.

The four required shared implementation files and the updated plan are included.
No listed path is included in this documentation commit. To regenerate:
`git status --porcelain --untracked-files=all` from the repository root.

```text
 M client/apps/admin/src/app/(hydrogen)/contacts/page.tsx
 M client/apps/admin/src/app/(hydrogen)/ecommerce/orders/[id]/page.tsx
 M client/apps/admin/src/app/(hydrogen)/ecommerce/orders/whatsapp/layout.tsx
 M client/apps/admin/src/app/(hydrogen)/sub-products/page.tsx
 M client/apps/admin/src/app/(hydrogen)/sub-products/sub-products-nav-gate.test.tsx
 M client/apps/admin/src/app/(hydrogen)/sub-products/sub-products-nav-gate.tsx
 M client/apps/admin/src/app/shared/contacts/contact-detail.tsx
 M client/apps/admin/src/app/shared/contacts/contact-form.tsx
 M client/apps/admin/src/app/shared/contacts/contact-loyalty.tsx
 M client/apps/admin/src/app/shared/contacts/contact-wallet.tsx
 M client/apps/admin/src/app/shared/contacts/contacts-list.tsx
 M client/apps/admin/src/app/shared/contacts/contacts-nav-header.tsx
 M client/apps/admin/src/app/shared/document-templates/document-export-dialog.tsx
 M client/apps/admin/src/app/shared/document-templates/document-template-settings.test.tsx
 M client/apps/admin/src/app/shared/document-templates/pdf-preview.tsx
 M client/apps/admin/src/app/shared/document-templates/use-document-preferences.ts
 M client/apps/admin/src/app/shared/ecommerce/order/order-gift.test.tsx
 M client/apps/admin/src/app/shared/ecommerce/order/order-view/index.tsx
 M client/apps/admin/src/app/shared/ecommerce/order/order-view/order-items-table.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/form-utils.ts
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/index.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-beverage-info.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-description.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-dietary.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-identification.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-origin.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-pricing.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-seo.tsx
 M client/apps/admin/src/app/shared/ecommerce/product/create-edit/product-tags.tsx
 M client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/index.tsx
 M client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/sizes.tsx
 M client/apps/admin/src/app/shared/inventory/inventory-adjustment-entry.test.tsx
 M client/apps/admin/src/app/shared/inventory/use-adjustment-entry.ts
 M client/apps/admin/src/app/shared/purchases/stock-transfer-detail.tsx
 M client/apps/admin/src/app/shared/purchases/stock-transfers-list.tsx
 M client/apps/admin/src/app/shared/roles-permissions/roles-permissions-view.tsx
 M client/apps/admin/src/app/shared/whatsapp-orders/builder-customer-bar.tsx
 M client/apps/admin/src/app/shared/whatsapp-orders/builder-header.tsx
 M client/apps/admin/src/app/shared/whatsapp-orders/invoice-panel.tsx
 M client/apps/admin/src/app/shared/whatsapp-orders/order-builder.tsx
 M client/apps/admin/src/app/shared/whatsapp-orders/whatsapp-orders-view.tsx
 M client/apps/admin/src/config/route-roles.test.ts
 M client/apps/admin/src/config/route-roles.ts
 M client/apps/admin/src/config/routes.ts
 M client/apps/admin/src/hooks/use-authorization.ts
 M client/apps/admin/src/layouts/hydrogen/tenant-menu-items.tsx
 M client/apps/admin/src/services/adminUser.service.ts
 M client/apps/admin/src/services/contact.service.ts
 M client/apps/admin/src/services/gemini.service.ts
 M client/apps/admin/src/services/mfa.service.ts
 M client/apps/admin/src/services/order.service.ts
 M client/apps/admin/src/services/stockTransfer.service.ts
 M client/apps/admin/src/services/warehouse.service.ts
 M client/apps/admin/src/services/warehouseStock.service.ts
 M client/apps/admin/src/services/whatsapp-order.service.ts
 M client/apps/admin/src/utils/print/doc-model.ts
 M client/apps/admin/src/utils/print/document-issuer.ts
 M client/apps/admin/src/utils/print/pdf-render.ts
 M client/apps/admin/src/utils/print/pdf-text.ts
 M client/apps/admin/src/utils/print/whatsapp-order-print.test.ts
 M client/apps/admin/src/utils/print/whatsapp-order-print.ts
 M client/apps/admin/src/utils/transformers/subProduct.transformer.ts
 M client/apps/admin/src/utils/variant-pricing.test.ts
 M client/apps/admin/src/validators/create-product.schema.ts
 M client/apps/platform/src/app/cookie-policy/_content/sections.tsx
 M client/apps/platform/src/app/forgot-password/page.tsx
 M client/apps/platform/src/app/invoice/[orderId]/page.tsx
 M client/apps/platform/src/app/layout.tsx
 M client/apps/platform/src/app/login/mfa-challenge/page.tsx
 M client/apps/platform/src/app/login/page.tsx
 M client/apps/platform/src/app/my-account/AccountShell.tsx
 M client/apps/platform/src/app/privacy-policy/PrivacyClient.tsx
 M client/apps/platform/src/app/product/[slug]/page.tsx
 M client/apps/platform/src/app/reset-password/page.tsx
 M client/apps/platform/src/app/seo-crawl.test.cjs
 M client/apps/platform/src/app/seo-growth.test.cjs
 M client/apps/platform/src/app/shop/page.tsx
 M client/apps/platform/src/app/sitemap.ts
 M client/apps/platform/src/components/Ads/AdSlot.tsx
 M client/apps/platform/src/components/Analytics/GoogleAdSense.tsx
 M client/apps/platform/src/components/Analytics/GoogleAnalytics.tsx
 M client/apps/platform/src/components/legal/CookieConsent.tsx
 M client/apps/platform/src/lib/consent.ts
 M client/apps/platform/src/lib/featureFlags.ts
 M client/apps/platform/src/lib/gtag.ts
 M client/apps/platform/src/lib/seoDescription.test.mjs
 M client/apps/platform/src/lib/seoDescription.ts
 M docs/memory/catalogue-haiku-55.md
 M docs/memory/marketplace-warehouse.md
 M docs/memory/roles_permissions_hardening.md
 M docs/memory/whatsapp-order-intake.md
 M docs/superpowers/plans/2026-11-17-subproduct-tenant-label-and-rename-aliases.md
 M server/__tests__/helpers/venueMongo.js
 M server/__tests__/inventoryStockCatalog.test.js
 M server/__tests__/korapay.charge.test.js
 M server/__tests__/marketCheckoutRecovery.mongo.test.js
 M server/__tests__/marketplaceDefaultWarehouse.test.js
 M server/__tests__/marketplaceUntrackedStock.mongo.test.js
 M server/__tests__/originalProductGenerator.test.js
 M server/__tests__/productResearch.service.test.js
 M server/__tests__/roleAssignment.test.js
 M server/__tests__/roleRoutes.test.js
 M server/__tests__/sizeDeletionPersist.mongo.test.js
 M server/__tests__/subproductGuardConsistency.test.js
 M server/__tests__/whatsappOrderInvoice.test.js
 M server/config/catalogueAi.js
 M server/config/permissions.js
 M server/controllers/employee.controller.js
 M server/controllers/gemini.controller.js
 M server/controllers/inventory.controller.js
 M server/controllers/order.controller.js
 M server/controllers/role.controller.js
 M server/controllers/stockTransfer.controller.js
 M server/controllers/user.controller.js
 M server/controllers/warehouse.controller.js
 M server/controllers/whatsappOrder.controller.js
 M server/helpers/resolveFlavorReference.helper.js
 M server/helpers/resolveTagReferences.helper.js
 M server/middleware/auth.middleware.js
 M server/models/MarketplacePaymentClaim.js
 M server/models/Order.js
 M server/models/RefreshToken.js
 M server/models/StockTransfer.js
 M server/models/User.js
 M server/routes/contact.routes.js
 M server/routes/gemini.routes.js
 M server/routes/inventory.routes.js
 M server/routes/role.routes.js
 M server/routes/stockTransfer.routes.js
 M server/routes/subproduct.routes.js
 M server/routes/user.routes.js
 M server/routes/warehouse.routes.js
 M server/routes/whatsappOrder.routes.js
 M server/services/batch.service.js
 M server/services/email.service.js
 M server/services/inventory.service.js
 M server/services/marketplacePaymentTrust.js
 M server/services/marketplaceWebhook.js
 M server/services/merchantFulfillment/actions.js
 M server/services/orderStatus.service.js
 M server/services/payment.service.js
 M server/services/product.service.js
 M server/services/productResearch.service.js
 M server/services/role.service.js
 M server/services/stockTransferReceive.js
 M server/services/storefrontLocationOrders.js
 M server/services/storefrontLocationStock.js
 M server/services/subproduct.service.js
 M server/services/user.service.js
 M server/services/warehouse.service.js
 M server/services/whatsappOrderInvoice.js
 M server/utils/frontendUrl.js
?? client/apps/admin/src/app/(hydrogen)/ecommerce/orders/whatsapp/customers/[id]/page.tsx
?? client/apps/admin/src/app/(hydrogen)/ecommerce/orders/whatsapp/customers/page.tsx
?? client/apps/admin/src/app/shared/contacts/contact-detail.test.tsx
?? client/apps/admin/src/app/shared/document-templates/pdf-preview.test.tsx
?? client/apps/admin/src/app/shared/ecommerce/order/order-view/order-header.tsx
?? client/apps/admin/src/app/shared/ecommerce/order/order-view/order-update.test.ts
?? client/apps/admin/src/app/shared/ecommerce/order/order-view/order-update.ts
?? client/apps/admin/src/app/shared/ecommerce/product/create-edit/apply-product-draft.test.ts
?? client/apps/admin/src/app/shared/ecommerce/product/create-edit/apply-product-draft.ts
?? client/apps/admin/src/app/shared/ecommerce/product/create-edit/generated-value.ts
?? client/apps/admin/src/app/shared/ecommerce/sub-product/listing-details-access.test.tsx
?? client/apps/admin/src/app/shared/ecommerce/sub-product/listing-details-access.tsx
?? client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/listing-access-gate.tsx
?? client/apps/admin/src/app/shared/roles-permissions/warehouse-access-mfa.tsx
?? client/apps/admin/src/app/shared/roles-permissions/warehouse-access.test.tsx
?? client/apps/admin/src/app/shared/roles-permissions/warehouse-access.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/builder-quotation-actions.test.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/builder-quotation-actions.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/customer-account.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/customer-directory.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/customer-payment-link.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/invoice-panel.test.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/quotation-payment-link.tsx
?? client/apps/admin/src/app/shared/whatsapp-orders/saved-quotations.tsx
?? client/apps/admin/src/services/warehouse-access.service.ts
?? client/apps/admin/src/utils/print/whatsapp-invoice-payment.ts
?? client/apps/admin/src/validators/create-product.schema.test.ts
?? client/apps/platform/src/app/invoice/[orderId]/invoice-payment-details.tsx
?? client/apps/platform/src/app/my-account/pay/[slug]/customer-payments.tsx
?? client/apps/platform/src/app/my-account/pay/[slug]/page.tsx
?? client/apps/platform/src/components/Analytics/TrackingScripts.tsx
?? client/apps/platform/src/components/Analytics/tracking-consent.test.cjs
?? client/apps/platform/src/hooks/useOptionalConsent.ts
?? client/apps/platform/src/lib/account-return-path.ts
?? docs/memory/agency-agents.md
?? docs/memory/storefront-seo-compliance.md
?? docs/platform-access-control-plan.md
?? docs/seo/storefront-review-2026-11-21.md
?? docs/skills/agency-ai-engineering/SKILL.md
?? docs/skills/agency-analytics/SKILL.md
?? docs/skills/agency-backend/SKILL.md
?? docs/skills/agency-brand/SKILL.md
?? docs/skills/agency-compliance/SKILL.md
?? docs/skills/agency-devops/SKILL.md
?? docs/skills/agency-finance/SKILL.md
?? docs/skills/agency-frontend/SKILL.md
?? docs/skills/agency-growth/SKILL.md
?? docs/skills/agency-incident-response/SKILL.md
?? docs/skills/agency-marketing/SKILL.md
?? docs/skills/agency-paid-social/SKILL.md
?? docs/skills/agency-ppc/SKILL.md
?? docs/skills/agency-product/SKILL.md
?? docs/skills/agency-qa/SKILL.md
?? docs/skills/agency-sales/SKILL.md
?? docs/skills/agency-security/SKILL.md
?? docs/skills/agency-seo/SKILL.md
?? docs/skills/agency-social-media/SKILL.md
?? docs/skills/agency-support/SKILL.md
?? docs/skills/agency-tracking/SKILL.md
?? docs/skills/agency-visual-storytelling/SKILL.md
?? server/__tests__/customerPaymentLink.test.js
?? server/__tests__/listingDetailsAccess.test.js
?? server/__tests__/platformContact.test.js
?? server/__tests__/product.generatedDraftSave.test.js
?? server/__tests__/productAiDetail.test.js
?? server/__tests__/stockTransferReceiptAccess.mongo.test.js
?? server/__tests__/warehouseAccess.mongo.test.js
?? server/__tests__/warehouseAccess.test.js
?? server/__tests__/warehouseValuationAccess.test.js
?? server/__tests__/whatsappCustomerAccountAccess.test.js
?? server/__tests__/whatsappQuotation.test.js
?? server/config/warehouseActions.js
?? server/controllers/customerPaymentLink.controller.js
?? server/controllers/listingDetailsAccess.controller.js
?? server/controllers/platformContact.controller.js
?? server/controllers/warehouseAccess.controller.js
?? server/controllers/whatsappQuotation.controller.js
?? server/helpers/normalizeProductFlavor.helper.js
?? server/models/WarehouseAccessGrant.js
?? server/models/WhatsAppQuotation.js
?? server/services/customerPaymentLink.js
?? server/services/listingDetailsAccess.js
?? server/services/postTransferReceipt.js
?? server/services/productFieldPrompts.js
?? server/services/productSeoCopy.js
?? server/services/warehouseAccess.js
?? server/services/warehouseStockReport.js
?? server/services/whatsappInvoiceBalance.js
?? server/services/whatsappQuotationPayment.js
```
