# DrinksHarbour Business administration

Platform staff reach the operations workspace at `/business-operations`.
Middleware and the Express Business API enforce access with platform admin roles.
Business customer organizations and external suppliers are independent of tenants.

Routes under the workspace use the administrative Business API for account
verification, membership settings, sourcing, requests and commercial actions.
Request detail is the working record for linked supplier offers and customer
quotations. Keep cost, supplier and margin fields inside the admin app.

The overview groups platform work by verification, request review, sourcing
and dispatch. Queue links open the corresponding status filter. Latest
submissions use the admin request list, and order performance uses the
existing Business overview totals.

The account directory supports verification shortcuts, server-side search,
sorting and pagination. Its URL holds the current filters and page. The
existing account detail remains the place to review documents, update
verification and manage membership.

Business Operations shares the Purchases workspace treatment. Its overview
uses compact queue cards, and the account, request, quotation and order
queues offer list and grid views over the same records.

The request directory has stage shortcuts for review, sourcing, quotations,
payment, procurement, delivery and closed work. Together they cover every
non-draft status exactly once (`requestStageTabs` in `request-queue-logic.ts`
mirrors `adminRequestStages` on the server). The desktop shortcuts and compact
stage selector show search- and session-scoped counts. Search sits in the main
toolbar, with exact status and recurring supply under Filters. An exact status
replaces the stage filter. Stage, exact status, recurring supply, search and
page are carried in the URL and restored by the request detail return link.
The list keeps the request and business together with status and requested
delivery in the same row. Both views use the same server pagination and report
product lines only. Past requested delivery days are flagged as overdue.

Request detail uses a compact action row and metadata strip. Products and
attachments sit alongside status updates and delivery requirements. The
sourcing and quotation sections remain on the same page, and a linked
quotation version opens automatically.

Section shortcuts focus their targets and respect reduced-motion settings.
Status changes refresh the detail resources and retain their confirmation
through the refresh. A failed detail refresh keeps the last loaded request
visible and pauses status editing until a retry succeeds.
