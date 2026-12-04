# Platform Access Control Implementation Plan

**Goal.** Enforce action permissions across DrinksHarbour, starting with warehouse operations, and manage grants from the existing Roles & Permissions page.

**Architecture.** Keep tenant identity authoritative in the authenticated request. Resolve operational permissions in the API against the actor, action, and resource. Keep access-management permissions independent from operational permissions.

## 1. Protect the existing delegation path

- [x] Reproduce tenant-admin privilege escalation through custom-role creation, reactivation, and assignment.
- [x] Constrain tenant admins to delegating permissions in their base role. Their custom grants do not expand their delegation authority. Tenant owners can delegate the broader tenant catalog.
- [x] Verify role routes, assignment, permission-catalog parity, and effective-permission behavior with the focused server suite.

## 2. Add warehouse assignments to Roles & Permissions

- [x] Add warehouse-scoped grants keyed by tenant, warehouse, and subject. Subjects may be individual tenant users or tenant custom roles. Require a unique subject per warehouse and reject foreign users, roles, and warehouse IDs.
- [x] Add owner-only read and mutation endpoints under the roles API. Validate every subject against the authenticated owner's tenant. Record grant changes in the privileged audit log.
- [x] Give the owner sole control of membership changes that confer warehouse permissions. Each role grant records the member's assignment revision. Removing and reassigning an access role requires renewed warehouse approval. Reactivating a role with a warehouse grant requires the tenant owner.
- [x] Add an owner-only Warehouse Access section to the existing Roles & Permissions view. Support individual and role assignments and show their source for a selected person and warehouse.
- [x] Test direct and role grants, cross-tenant requests, tenant-admin self-grants, role reactivation, and immediate revocation for the staff listing read path.
- [x] Reuse the existing two-factor verification endpoint when a warehouse grant change requires fresh proof. Retain the pending assignment through verification.

Role grants will store the members explicitly approved by the owner. A role
assignment made in the regular People table cannot add warehouse access by
itself. The grant editor will show the approved members so the owner can revise
them alongside the warehouse permissions.

## 3. Enforce warehouse access throughout inventory and purchasing

- [x] Require staff counted adjustments to have the inventory adjustment permission and an explicit stock-adjust grant for the destination warehouse. The count uses the existing transactional adjustment service.
- [x] Use explicit staff grants to view transfers, dispatch from the source, and receive at the destination. Scope the transfer list and its status totals. Expose dispatch and receive on the existing transfer detail page.
- [x] Commit transfer batches, both warehouse quantities, movement ledgers, and the resulting receipt in one transaction. Retry the same request ID without posting stock twice.
- [ ] Define separate actions for stock viewing and adjustments, purchase order creation and approval, purchase receipt, and transfer initiation, dispatch, and receipt. Owners and admins need an explicit warehouse grant to perform warehouse operations.
- [ ] Check purchase creation against the order warehouse. Check receiving, posting and returns against the actual warehouse on each receipt line, including split receipts and destination changes. Keep existing purchase approvals and plan eligibility in the authorization chain.
- [ ] Check transfer dispatch against the source and receipt against the destination. Define authorization for edits, re-routing, returns, cancellations, and duplicate requests against the actual affected warehouses. Check both sides for a one-step transfer that posts both stock movements.
- [ ] Apply the check to warehouse, inventory movement, legacy direct-transfer, purchase, warehouse history, product-level stock, and notification endpoints. Review POS, fulfillment, automated receiving, and other internal stock writers for their separate actor and resource rules.
- [ ] Test allowed and denied direct API requests from each tenant role, both transfer directions, split receipts, alternate routes, and attempts to use foreign or unauthorized resource IDs.

## 4. Apply the same scope to reports and exports

- [x] Scope the staff stock report at `GET /api/warehouses/stock/all`. Its CSV download uses explicit warehouse grants as well and is exposed on the staff Listing Details page. Filter stock rows at query time and omit prices, valuation, and synthetic catalogue-wide stock.
- [x] Scope staff inventory valuation, low-stock, movement history, and per-listing inventory summaries when they also have inventory report access. Bypass the valuation cache and omit legacy movement balances that can contain tenant-wide quantities.
- [ ] Inventory reporting and exports must query only warehouse rows the actor is allowed to see. Apply that restriction before aggregating totals, counting rows, filtering, paginating, or generating a report file. Existing module-level report and export rules also apply.
- [ ] Check warehouse detail and history, cross-warehouse analysis, inventory valuation and low-stock alerts, purchase analytics, receipts, movement exports, and indirect counts in dashboards. Inspect browser-generated downloads and ensure their source data has already been filtered by the server.
- [ ] Scope report-cache entries to the effective warehouse permissions or bypass the cache for these reports until it can enforce revocation. Resolve grants before lookup. Recheck authorization when serving any persisted export.
- [ ] Test mixed warehouses, explicit denied warehouse filters, downloads, aggregate totals, and reads from a warmed cache after revocation.

## 5. Apply the same permission model to the rest of the product

- [x] Make listing-view and listing-edit permissions operative for tenant staff via the existing custom-role editor. The staff Listing Details screen supports short and full descriptions and search metadata. Its API has a field allowlist and only returns approved warehouse quantities.
- [ ] Bring existing tenant manager listing, detail, and edit surfaces under the same permission model. Keep pricing, publishing, deletion, bulk edits, and central Product data under their separate rules.
- [ ] Keep quantity visibility and stock adjustments independent from SubProduct editing. Calculate every displayed quantity and total from warehouses where the user has a stock-view grant, including on listings, detail views, reports, and exports. Omit quantity fields when the user has zero stock-view assignments. Reject stock changes submitted through a details edit.
- [x] Test the new staff Listing Details workflow for read-only roles, editing tenant-owned fields, and omitting quantities without grants. Verify that users assigned one warehouse see only its quantities. Existing tenant manager and report surfaces still need equivalent tests as they are integrated.
- [ ] Inventory the backend guards and frontend actions by module. Record which permissions have API enforcement, which are currently descriptive, and which actions need narrower permissions. Start with orders and refunds, POS, customer records, finance, employee management, settings, and integrations. Then cover the remaining enabled modules.
- [ ] Keep fixed platform privileges and tenant business roles distinct. Use the existing permission catalog and route metadata where possible. Enforce action, tenant, and resource rules at the API and mirror them in the UI once verified.
- [ ] Before enabling warehouse enforcement for existing tenants, give each owner a way to review and set starting assignments. Existing warehouse managers can inform the review. Test a tenant with multiple warehouses, split duties, and users with zero assignments.

## Remaining enforcement before rollout

The new staff listing and stock-report paths use warehouse grants. Existing
tenant-manager routes and other modules retain their previous access rules.
There is no activation switch for a partial rollout. Finish guarding purchase
validation and receipt targets, transfer transitions and both legacy movement
paths, aggregate reports, existing export sources, and other stock-bearing
responses before enabling strict warehouse access across the tenant.

Transfer receipts now update stock and transfer state together. The two-sided
staff path is covered from list and detail through dispatch and receipt.
Transfer creation, returns, closeout, alternative posting paths, and
tenant-manager enforcement still need to be brought under explicit grants.

| Area | Current boundary | Next enforcement work |
| --- | --- | --- |
| Warehouse operations | `warehouse.routes.js` and `inventory.routes.js` use separate guards. Staff stock reports and valuation use scope, while other inventory routes still accept custom inventory actions without a warehouse scope. | Apply warehouse checks to counts, low-stock alerts, batches, adjustments, movements, and both direct transfer paths. Some legacy movement balance fields hold tenant-wide totals. Omit or recompute those fields for scoped responses and resolve a movement's persisted warehouse before a reversal. |
| Purchases | `purchaseOrder.routes.js` uses a manager role. Order and receipt warehouses are resolved separately in the controller. | Check order drafts and approval at the order warehouse. Check every actual posting and return warehouse. Scope analytics and receipt files before serving them. Cover purchase agreements and vendor returns that can make or reverse stock movements. |
| Transfers | `stockTransfer.routes.js` uses a manager role. The dispatch and receiving handlers also have legacy warehouse-manager checks. | Replace the bypasses with the explicit source and destination permissions. Apply the same checks to status transitions, history-based returns, cancellations, and retries. |
| Orders and POS | `order.routes.js` uses role guards for several back-office actions. POS refunds already require a POS-specific permission. | Keep fulfillment, refund, cancellation, and receipt access independently assignable. Preserve register and shop binding for POS credentials. |
| Contacts and customer balances | `contact.routes.js` uses the same manager guard for contact details, spending, wallet, and loyalty operations. | Split contact edits and contact history from balance and points changes. Retain the platform-only audience for platform contact records. |
| Accounting | `accounting.routes.js` uses a router-wide manager guard. | Separate financial viewing and exporting from creating drafts, posting entries, and initiating money movement. |
| Employee and key management | `employee.routes.js` groups staff data, access assignments, and POS PIN changes. API key routes already enforce settings permissions. | Separate staff profile administration, role administration, account status, and POS credentials. Keep warehouse grant ownership exclusive to tenant owners. Review API-key creation and revocation independently of ordinary settings edits. |

## Local verification on 2026-11-16

- The 79-test warehouse, inventory, and role regression run passed against disposable MongoDB.
- The 19-test transfer run passed, including rollback, concurrent retry, and staff access at the source and destination.
- Admin TypeScript checking and focused UI tests passed, including owner two-factor verification and staff listing navigation.
- The full server run found a missing explicit role guard on the delegated listing routes, a marketplace checkout assertion requiring an active default warehouse, and 11 timed-out MongoDB fixtures. The listing routes now have an explicit tenant audience, and the focused 55-test rerun passed. The marketplace assertion and timeouts remain unresolved.
