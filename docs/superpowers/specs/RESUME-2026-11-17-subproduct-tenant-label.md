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

## Re-verification 2026-12-07

Feature is fully committed on `main` (backlog commits `483fc5bb`, `26fb3a5f`).
- Feature tests: server 8 files 38/38, admin 3 files 69/69.
- Local end-to-end on a THROWAWAY replica set (127.0.0.1:27035, started with
  `watch-store/e2e/core/start-mongo.sh`, `WATCH_E2E_MONGO_PORT=27035`), real
  services, no mocks: `node server/scripts/check-tenant-label-e2e.local.js` —
  12/12: tenant A submits "Henkessy" → label + submittedName saved, pending;
  admin renames to "Hennessy VSOP 70cl" + approves → alias kept; A's list still
  shows "Henkessy"; tenant B typing "Henkessy" links to the SAME product (1 product
  total); clearing the label sets null. The script drops its DB and refuses any
  host but :27035. A libc++ "mutex lock failed" abort at exit is teardown noise.
- Not checked: the admin UI in a browser (rendering covered by admin tests only).
- Known scope gap: POS still shows the platform name, not tenantLabel (design
  said "dashboard/POS"; implementation narrowed to listing pages).

## Relink guard — 2026-12-07 (UNCOMMITTED)

User decision: a tenant's name belongs to the product it was written for. If a
listing is moved to a different Product (duplicate merge / relink — no in-app
move tool exists; user chose "just guard the name"), PAUSE the label and ask.
- `SubProduct.tenantLabelProduct` (ObjectId, null): set at creation and whenever
  the label TEXT changes or `tenantLabelKeep: true` is sent; cleared with the label.
  The edit form re-sends the label on every save, so an unchanged label never
  re-confirms itself. null + label = legacy, treated as current (no backfill).
- Admin `isTenantLabelStale` / `activeTenantLabel` (sub-product-list/filtering.ts):
  stale label is NOT displayed (platform name shown). List row shows an amber
  notice with "Keep my name" / "Use platform name"; grid cards show a notice;
  edit page `TenantListingLabel` shows the same choice (applies on save);
  details page + CSV export use the active label.
- Files: server/models/SubProduct.js, server/services/subproduct.service.js,
  admin filtering.ts, columns.tsx, table.tsx, ProductGridCard(.Compact).tsx,
  product-details.tsx, create-edit/tenant-overrides.tsx,
  utils/transformers/subProduct.transformer.ts, validators/sub-product.schema.ts,
  services/subproduct.service.ts; tests in subproductTenantLabel(.Update).test.js
  and filtering.test.ts; check script server/scripts/check-tenant-label-e2e.local.js.
- Verified: server feature tests 43/43; admin filtering 47/47; admin tsc clean on
  changed files; local real-service check 15/15 incl. relink. Full admin vitest:
  58 failures in 16 accounting/inventory/warehouse files (undefined localStorage),
  none touched here. Not browser-checked.
- POS (2026-12-07, user asked): server `utils/tenantLabel.js`
  (`activeTenantLabel`, `withTenantProductName`, same stale rule). `GET /api/pos/products`
  rewrites `product.name` to the tenant's active label and keeps
  `product.platformName`; till search matches both. POS order receipt lines
  (`_name`) use the label too. TENANT-ONLY: never apply to storefront responses.
  Offline cache picks it up via `product.name`. Saved order items carry no name
  snapshot, so later order-history views still resolve the platform name.
  Tests: tenantLabelDisplay.test.js 5/5, POS controller files 73/73, local check 17/17.

## Order names + rename score — 2026-12-07 (DONE, UNCOMMITTED)

### Saved orders show the tenant's own name
Orders keep NO item-name snapshot (`_name`/`_variant` are dropped by the strict
order item schema), so names resolve on read. Tenant read paths now use
`tenantItemName(item)` (server/utils/tenantLabel.js) = active label of the
populated `items.subproduct` (needs `TENANT_LABEL_SUBPRODUCT_FIELDS` =
`tenantLabel tenantLabelProduct product`) || `product.name`. Because it is
resolved on read, orders saved before a rename show the tenant's CURRENT name
(user's ask). Stale labels (relinked product) are hidden like elsewhere.
- CHANGED: `services/orderAccess.js` `project()` tenant scope → `product.name` =
  tenant name, `product.platformName` = canonical (label fields never leave the
  server); used by `getAllOrders`, `getOrder`, `getOrderByNumber`,
  `getOrderByReceipt` in `controllers/order.controller.js`, which populate the
  label fields ONLY for merchant staff (`withTenantLabelFields`, `orderAccess.staff`).
- CHANGED: POS report lines `services/posReportOrder.service.js` (order list,
  session orders, order analysis via `reportOrderQuery` in pos.controller.js) and
  the Z-report breakdown `buildProductBreakdown` + its three populates in
  `controllers/pos.report.controller.js` (session/daily/summary reports).
- LEFT (deliberately): customer views (`getMyOrders`, customer/guest scope of
  `project`) and platform-admin scope — Product.name is canonical there;
  storefront; refund error text in pos.controller.js (`orderItem.product?.name`,
  one-line message); invoices/PDF snapshots (immutable documents); the till
  receipt itself already used the label (`_name`, earlier work).

### Name-match score on a listing rename
- `server/utils/nameSimilarity.js` + identical `client/apps/admin/src/utils/name-similarity.ts`
  (`nameMatchScore`, `MIN_TENANT_LABEL_SCORE = 40`). "Smart match" (user, 12-07:
  "Jameson shouldn't be a match at all for Hennessy VSOP 70cl"). The score asks
  whether the name identifies the SAME product:
  - normalise (lowercase, strip accents, drop `.`/`'`, other punctuation → space);
  - words are filler (`my`, `the`… ignored), descriptor (sizes `70cl`/`12yo`,
    grades `vsop`/`xo`, drink types `whisky`/`wine`, `special`/`reserve`… —
    EXACT match only, weight 0.3) or identity (brand/product words — fuzzy:
    Levenshtein ratio, abbreviation prefix ≥3 chars = 0.9, shared prefix ≥4 =
    lcp/len for nicknames; anything under 0.7 counts as 0, weight 1);
  - no identity word matching the product → 0; else weighted mean × 100.
    A product named only in generic words matches on those words instead.
  - Vectors (both suites): Henkessy 88, Hennessy 100, Henny 80, Hennesy Special 67,
    Hennessy XO 77, Jameson / Jameson 70cl / Jameson VSOP / VSOP 70cl / Henkell = 0.
  - Messages: score 0 → `"X" does not match "P" (0% match)…`; else `only a N% match`.
- Server: `updateSubProduct` → `assertTenantLabelMatchesProduct` (candidates
  Product.name, brand name, submittedName, nameAliases). Scored when the label
  TEXT changes or `tenantLabelKeep: true`; not on creation, clearing or an
  unchanged re-save. 400 ValidationError: `"X" is only a N% match for "P"…`.
- Admin: `create-edit/tenant-label-score.ts` (when to score) +
  `TenantListingLabel` live "Name match: N%" line; under 40% a red alert and the
  form schema (`tenantLabelScore`, client-only, never sent) blocks Save. Client
  candidates = product name + brand only (aliases/submittedName are not sent to
  tenants), so the client can be slightly stricter than the server.
  List "Keep my name" already toasts the server's message (service passes it through).
- NOTE: the relink "Keep my name" for an UNRELATED product is now rejected by the
  score (e2e proves it); the tenant must type a related name or use the platform name.

### Verified
- Server: nameSimilarity 13/13, subproductTenantLabelUpdate 15/15, new
  tenantLabelOrderHistory 5/5; 54 related server files 398/398 (before the smart
  match rework; feature files re-run after it 36/36).
- Admin: name-similarity + tenant-label-score 20/20; sub-product folder 42 files
  228/228; tsc clean on changed files.
- Local real-service check `server/scripts/check-tenant-label-e2e.local.js` 24/24
  on a throwaway replica set :27035 (started with
  `TMPDIR=<own dir> WATCH_E2E_MONGO_PORT=27035 sh ~/Documents/watch-store/e2e/core/start-mongo.sh`
  — the default TMPDIR data folder may be locked by another session's :27031 mongod).
  Covers low rename rejected, close rename accepted, order saved before the
  rename shows the new name in tenant detail + list, customer still platform name.
- Not checked: the admin form and order screens in a browser.

### Placement fix — 2026-12-07 (UNCOMMITTED)
User: "the changes aren't working on the subproduct page" (screenshot: edit page,
Product step, no listing-name box). `TenantListingLabel` was mounted AFTER the
whole two-column ProductStep, i.e. at the very bottom below Sizes. Now passed as
`ProductStep listingLabel` and rendered inside the Product Info card right under
the selected catalogue product (edit mode only). Test: product-step.test.tsx
"listing name placement". Admin sub-product folder 41 files 216/216; tsc clean.
Not browser-checked. All of this is uncommitted, so a deployed (Vercel) admin
shows none of it until committed + deployed.

### Rename on the selected-product card — 2026-12-07 (UNCOMMITTED, replaces the placement fix)
User: rename should live on the green selected-product card and the score show
only while editing that name. New `create-edit/selected-product-name.tsx`
(tests selected-product-name.test.tsx 7/7) replaces the card title in
`basic-info.tsx` when `renameable` (= edit mode, via `ProductStep renameable`):
- view: tenant name (or catalogue name) + pencil "Rename"; "Catalogue name: …"
  under a tenant name; stale label → amber Keep my name / Use catalogue name.
- edit: inline input (Enter = Done, Esc = Cancel), live match meter (red <40
  "No match", amber <70 "Weak", green), red alert + Done disabled under 40;
  Cancel restores the previous name; typing the catalogue name or "Use catalogue
  name" clears the label. Form schema still blocks Save via tenantLabelScore.
- index.tsx no longer mounts `TenantListingLabel` (left in tenant-overrides.tsx
  for the unmounted legacy panel); brand name now comes from the selected product.
Admin sub-product folder + name-similarity 43 files 237/237; tsc clean on
changed files. Not browser-checked (local dev needs the user's sign-in).
- Follow-up (user): the editor must be a MODAL, not open inside/below the card.
  The pencil now opens a `rizzui/modal` "Rename for your store" (catalogue
  product reference, name input, match meter, Use catalogue name / Cancel /
  Apply name). Closing animates, so tests wait for the dialog to leave.
  Tests 8/8; admin sub-product + name-similarity 43 files 238/238; tsc clean.
  Not browser-checked.
- Follow-up (user): the card must not change while typing. The modal now edits
  a local draft (own match meter); the form + card change only on Apply name;
  Cancel/Esc/✕ just close. The name box gets focus + selection on open (the
  dialog otherwise focuses ✕ first). Tests 10/10; folder 43 files 239/239; tsc
  clean. BROWSER-CHECKED on local admin :3001 (Wild Turkey American Honey):
  modal opens from the pencil, typing replaces the name, Jameson 0% blocked,
  "Wild Turky Honey" 94%, card unchanged while typing, Esc leaves "All changes
  saved". Nothing applied/saved (local API = live Atlas).

## Documents show the tenant name — 2026-12-14 (IN PROGRESS, UNCOMMITTED)
User: "the tenant's listing name should be what is displayed on purchases, sales, pos etc".
Rule (same as order history): on READ, a product line whose listing has an ACTIVE
tenant label shows that label; lines without a label keep their stored name snapshot.
DONE (server, load-checked only, NO tests yet):
- `server/utils/tenantLineNames.js`: `applyTenantLineNames(docs, tenantId, {idKey,nameKey})`
  (one batched, tenant-scoped SubProduct lookup), `PURCHASE_LINES`/`TRANSFER_LINES`
  (subProductId/subProductName), `SALES_LINES` (subproduct/name; section/note lines skipped).
- purchaseOrder.controller: getPurchaseOrder + getPurchaseOrders apply it; enrichPOItems
  fallback name uses the label.
- stockTransfer.controller: getStockTransfer + getStockTransfers apply it; enrichItems fallback uses the label.
- salesOrder.controller: getSalesOrder + getSalesOrders (paginated path) apply it.
DONE 2026-12-14 (follow-up session, UNCOMMITTED, test-first):
1. Sales grouped list (`groupBy`): group docs go through ONE batched
   `applyTenantLineNames` call, split back per group. The grouped fetch projects
   `-items`, so today it is a no-op (no lines → no SubProduct query); pinned so the
   two list paths cannot drift.
2. Admin pickers name NEW lines `activeTenantLabel(sp) || <old fallback>`:
   purchases-create, purchases-edit, purchases-product-line-search,
   stock-transfer-create, sales/product-line-search (exact + smart search),
   sales/sales-catalog-data (RawProduct gained tenantLabel fields),
   purchases/pricelists/product-picker, pos-loyalty (picker + chip names),
   pos-combo-picker, warehouses/product-inventory-page. filtering.ts:
   `activeTenantLabel`/`isTenantLabelStale` take a loose `TenantLabelSource`
   so raw API rows type-check. Fetches checked: `/api/subproducts` list+detail and
   `/api/scan/smart-search` already return the label; POS products already do
   (and rename product.name); **`/api/warehouses/:id/stock` did NOT** — its
   subProduct populate now selects `tenantLabel tenantLabelProduct` (tenant-scoped
   route; storefront untouched).
4. Tests: `server/__tests__/tenantLineNames.test.js` (8: label wins, no label keeps
   snapshot, stale ignored, foreign tenant ignored + scoped query, section/note
   untouched, purchase keys + no mutation, no lines/no tenant → no query, grouped
   list), `server/__tests__/tenantLabelPickerFields.test.js` (warehouse stock
   populate), admin `sub-product-list/tenant-label-pickers.test.tsx` (4: helper
   types, catalogue mapper, sales + purchase line search picks).
   Verified: server label/sales/warehouse/transfer/purchase suites 349 pass 10 skip
   0 fail; admin sales+sub-product+purchases+POS+warehouses 1382 pass, 11 fail =
   known localStorage failures in profit-analysis.test.tsx only; admin tsc exit 0.
   Not browser-checked.

## Shops and warehouses show the tenant name — 2026-12-15 (UNCOMMITTED)
User: "same thing for shops and warehouses". Server-side only (pages read
`product.name` / `productName`, so no client change). Tenant-scoped routes only:
- `warehouse.service` getWarehouseStock (`/api/warehouses/:id/stock`, shop + warehouse
  detail) and getStockByWarehouse (`/api/subproducts/:id/stock-by-warehouse`, product
  page): `subProduct` passes through `withTenantProductName` (product.name = label,
  product.platformName = catalogue name). getAllStock (`/stock/all`, inventory +
  stock analysis): `productName` = label; its populate now selects the label fields.
- `warehouseHistory.products` (history product filter) and `warehouseHistory.service`
  movement rows: label first.
- `warehouseProfitTaxonomy` (location profit analysis, already a tenant-scoped
  listing lookup): row.product = label. Search runs after, so it matches the label.
Tests: `server/__tests__/tenantLabelWarehouseNames.test.js` (7). Server label/
warehouse/inventory/location/transfer suites 261 pass 18 skip 0 fail. Not browser-checked.

## Vendor documents show the tenant name — 2026-12-15 (UNCOMMITTED)
User said yes to vendor bills, vendor returns and purchase agreements (was LEFT item 3).
All three keep a `subProductId`/`subProductName` snapshot (no populate), so they reuse
`applyTenantLineNames` with new field sets `VENDOR_BILL_LINES`, `VENDOR_RETURN_LINES`,
`PURCHASE_AGREEMENT_LINES` (`server/utils/tenantLineNames.js`). Tenant read paths:
- `vendorBill.controller` getVendorBill (bill lines + the attached `returns` from
  getBillReturns) and getVendorBills.
- `vendorReturn.controller` getVendorReturn (return lines + the populated `vendorBill`
  lines) and getVendorReturns.
- `purchaseAgreement.controller` getPurchaseAgreement (lines + `tenderResponses[].items`)
  and getPurchaseAgreements.
No server PDF/print for these (the admin builds prints from the read data). All three
models have symmetric toJSON/toObject `{virtuals:true}`, as do the populated models, so
returning `toObject` copies keeps the response shape.
Admin: `purchases-agreement-create.tsx` ProductPicker (now a named export) names new
lines `activeTenantLabel(sp) || product.name…` (POS products endpoint returns the label
fields). Bill-create and return-create copy names from `getPurchaseOrder`, already
labelled server-side — unchanged. Stored snapshots on create are untouched.
Tests: `server/__tests__/tenantLabelVendorDocs.test.js` (9: rule per field set incl. stale,
foreign tenant, scoped query; detail + list per document type through the real
controllers with stubbed models); admin `purchases/purchases-agreement-picker-label.test.tsx` (2).
Verified: server vendor/agreement/tenantLabel/tenantLineNames suites 122 pass 0 fail;
admin purchases + sub-product-list 324 pass; admin tsc exit 0. Not browser-checked.

## 2026-12-19 — Wyn City bulk listing names from their Odoo export (580 APPLIED; rest awaits owner)

Script (UNCOMMITTED): `server/scripts/set-wyncity-tenant-labels.js`; tests
`server/__tests__/setWyncityTenantLabels.test.js` (6/6). Source file:
`~/Downloads/Product (product.template) (21).xlsx` (Name, Barcode; 2,843 rows).
Tenant `wyncity` = 699165839f3308b1baeca8fc ("Wine City" in speech).

Rules agreed with the owner: match by SIZE barcode (barcode/gtin/upc/ean, then
leading zeros ignored, then catalogue Product barcode limited to Wyn City
listings); rows without a barcode skipped; size endings stripped; one name per
listing; conflicts, score < 40 and borderline 40–59 (often a listing linked to
the wrong catalogue product) are NOT pre-approved. Apply writes tenantLabel +
tenantLabelProduct = current product, in one transaction, one AuditLog row each
(`SUBPRODUCT_TENANT_LABEL_SET`, category bulk). Product.name never touched.

Dry run (read-only) 2026-12-19: 1,702 of 2,320 barcoded rows matched → 1,634
listings: 580 ready, 34 borderline, 8 replace an existing label, 967 identical to
the platform name, 7 low score, 25 conflicting names, 13 already set. 618
barcodes match nothing (not archived, not on any other tenant — not on DH).
Report: `docs/reports/wyncity-tenant-labels-dry-run-2026-12-19.md`; approval
sheet `docs/reports/wyncity-tenant-labels-2026-12-19.csv` (apply=yes = write).

APPLIED 2026-12-19 (owner approved in chat: "Yes, apply 580"): the 580 "ready"
listings only, from `docs/reports/wyncity-tenant-labels-2026-12-19-approved-580.csv`
→ written 580, skipped 0, 580 AuditLog rows. Re-verified read-only: 580/580
labels + tenantLabelProduct match; dry run now ready 0 / already set 593; Wyn
City labelled listings 26 → 606. The dry-run report + CSV in docs/reports/ were
regenerated AFTER the write (they show the post-apply state).

STILL OPEN (owner to decide; nothing written): 34 borderline (likely wrong
catalogue links — relink, not rename), 8 replace an existing label, 7 score < 40,
25 conflicting names, 967 same as platform name (recommend skip). To apply more:
copy the CSV, set apply=yes (fill proposedName for conflicts), then
`node -r dotenv/config scripts/set-wyncity-tenant-labels.js --apply --approved <csv>`
from server/ and re-run the dry run.

## Search + every tenant surface uses the tenant name — 2026-12-19 (UNCOMMITTED)
User (voice): "while creating a purchase, the search should use the tenant's stored
name, not the product name… even the catalogue… everything should use the tenant
product name." Rule: on tenant-scoped reads a listing's name = active label
(`activeTenantLabel`) || Product.name, for DISPLAY and for SEARCH (search also still
matches the catalogue name). Platform-wide reads (no tenant) and storefront keep
the canonical Product.name.

New helpers in `server/utils/tenantLabel.js`:
- `tenantLabelSearchClause(regex)` — SubProduct filter matching the ACTIVE label
  (`tenantLabelProduct` null or = `product`); OR it next to the platform match.
- `TENANT_PRODUCT_NAME_EXPR` — aggregation expression of the same rule for a
  pipeline whose `product` is looked up + unwound.

Changed (root cause of the user's report first):
1. `GET /api/subproducts?search=` (`subproduct.service getMySubProducts`) matched only
   SKU + Product.name → now also `tenantLabelSearchClause` when tenant-scoped. Feeds
   purchase create/edit line search, sales line search, smart-search's literal pass,
   POS loyalty picker.
2. `GET /api/subproducts?view=catalogue` (`services/sales-catalogue.js`, purchase AND
   sales catalogue modals): projects `tenantLabel tenantLabelProduct`; on a tenant
   catalogue `product.name` = label (before `$facet`, so search/sort/count use it),
   `product.platformName` = catalogue name and is searched too. `salesCatalogue.test`
   phrase count 16 → 20 (one more path).
3. `GET /api/subproducts/listing-details` (staff listing details): label searched +
   shown (`withTenantProductName`).
4. `GET /api/pos-combos/products` (combo builder + `pos-combo-picker`): its `.select()`
   lacked the label fields — added; rows go through `withTenantProductName`.
5. `GET /api/inventory/movements` (inventory dashboard, receipts, deliveries,
   adjustments, internal): subProduct populate gets the label; tenant reads set
   `product.name` + `subProduct.product.name` = label (`tenantMovementName`).
6. `services/restock/reader.js readEvidence` (reorder planning, warehouse risk,
   order plan, restock notifications/insights): listings via `withTenantProductName`.
7. Admin `sub-product-list`: `ExpandedSubProductRow` "Product Name" and the custom
   filter "Name" rule (`getRuleValue`) use `displayLabel`.

Already label-aware (checked, unchanged): POS products (renames + searches label and
platformName), `/api/warehouses/:id/stock` (stock-transfer catalogue, shop/warehouse
pages, `warehouse-ref-helpers`), `/stock/all` (inventory + warehouse analysis product
filter), pricelists product picker (POS products), purchase/sales catalogue cards
(`mapCatalogueProduct` uses `activeTenantLabel`), documents (tenantLineNames).
Deliberately LEFT canonical: storefront (`storefrontCatalog`, platform app), super-admin
platform product list/review/pending queue, brands/categories pages, chatbot,
price-checker kiosk (customer-facing, own endpoint). Not swept: promotion suggestions
(`promotionSuggestions/reader.js` populates product name — check if the tenant sees
product names there), `getInventorySummary` recent movements (product page, name not
shown per row), stock-transfer catalogue search does not also match the platform name.

Tests: `server/__tests__/tenantLabelSearch.test.js` (9; the real-mongod case runs with
`TENANT_LABEL_SEARCH_MONGO_URI=mongodb://127.0.0.1:<port>/tenant_label_search_test_x`
on a throwaway `mongod --dbpath <scratch> --port <port>` — passed: stale label neither
matches nor shows, label sorts, catalogue name still finds), admin
`sub-product-list/tenant-label-surfaces.test.ts` (1). Verified: 86 related server files
433 pass / 22 skip / 2 fail (unrelated: untracked `setWyncityTenantLabels.test.js` needs
a missing script; `subproductDetailStats.mongo` needs the venue replica URI); admin
sub-product + purchases + sales 749/749; inventory failures = known undefined
localStorage only; tsc clean on changed files. Not browser-checked.

### Warehouses search by the tenant name — 2026-12-19 (UNCOMMITTED)
User: "The tenant should be able to search based on his tenant's name in the warehouses."
Server stock reads already carried the label since 12-15 (so label search worked once
the rows were named); added the platform-name FALLBACK match and client robustness:
- Server: `warehouse.service getAllStock` rows add `platformName` (only when a label
  replaced the name); `warehouseHistory.products` options add `platformName` likewise.
- Admin: `warehouse-ref-helpers` `productNameOf` = `activeTenantLabel(sp) || product.name`,
  new `platformNameOf`; warehouse-detail search chips (`stock-filters` haystack) match
  both; `warehouse-analysis-helpers` `product_search:` matches `platformName`, new
  `stockRowSearchText` used by `stock-drill-drawer`; analysis + location-history product
  pickers carry `platformName` and match via new `matchProductOptions` (product-filter.tsx);
  `StockRow.platformName?` + label fields on `WarehouseStockRow` types.
- Already fine: product page `/warehouses/product/[id]` (stock-by-warehouse labelled,
  per-product so no search), location profit analysis (server row.product = label, search
  after), transfer-stock modal (productNameOf), warehouse-transfer-drawer (no names).
Tests: admin `warehouses/tenant-name-search.test.ts` (4), server
`tenantLabelWarehouseNames.test.js` (+1, 2 extended). Verified: server tenantLabel+warehouse
files 226 pass/4 skip; admin warehouses 193 pass, 11 fail = known localStorage in
profit-analysis.test.tsx; tsc clean on warehouses. Not browser-checked.
- Full Warehouses sweep (user: "everything under warehouse"), every endpoint the
  `app/shared/warehouses` + `(hydrogen)/warehouses` pages call:
  labelled + searchable: `:id/stock`, `stock/all` (+ staff quantity report — now keeps
  `platformName`, not a CSV column; `warehouseStockReport.quantityReport`),
  `subproducts/:id/stock-by-warehouse`, `:id/history` (movement rows; product filter via
  `history/products`), `:id/profit-analysis`, selected-transfers export (`getStockTransfer`,
  tenant line names since 12-14). No product names (nothing to do): `:id/batches`,
  `:id/movements`, `line-pricing`, `last-sales`, `last-cost`, `transfer`, managers,
  settings, `pos/reports/summary`, location activity. History search matches document
  numbers/vendor only (by design) — products are picked with the product filter.
  Not changed: stock-transfer catalogue (under purchases) doesn't match the platform name.
  Server tenantLabelWarehouseNames 9/9 + inventoryStockCatalog pass.
