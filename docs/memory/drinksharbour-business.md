# DrinksHarbour Business

The storefront exposes `/business`, `/business/register`, `/business/dashboard`,
and procurement request pages. The platform admin entry point is
`/business-operations`. The four Business routers share the `/api/business`
prefix. Rollout requires the existing auth and private-document paths and a MongoDB
deployment that supports transactions.

Business accounts are customer organizations linked to existing user accounts.
They have independent membership roles and status. Commercial actions read the
organization from the authenticated membership and approved account. Platform
operations require an unscoped admin. See [account policy](business-account.md)
and [sourcing policy](business-sourcing.md).

Draft requests can reference catalogue products, carry custom lines, or use a list
attachment. A draft supports three files up to 4 MB each. CSV and Excel with
recognizable headings are parsed locally. Claude Haiku 5.5 can suggest items
from other supported documents or pictures when Anthropic is configured. The
customer chooses which suggestions to add. Admins can transcribe attachment-only
submissions without overwriting customer-entered lines. Recurring requests store
the requested cadence and start date. They are reviewed manually.

Business quotations extend the existing quotation model. The published version
records a private sourcing snapshot. Scope and revision checks serialize sourcing,
quote issuance, and customer acceptance. Accepted quotes are prepaid through
KoraPay with either one payment or an admin-authorized deposit and balance.
Gateway evidence and payment claims control receipt allocation. Fulfilment updates
change the linked paid Order and BusinessRequest in one transaction. The invoice view
prints from the accepted quote and paid Order snapshots.

Still pending: supplier purchase orders and stock receipt workflow need real
purchasing tenant, internal vendor mappings, and receiving warehouse identities.
Proof of delivery and multi-destination delivery require additional fulfilment
integration. Recurring execution, platform ledger posting, refund processing, and
automated commercial discount policies are outside the current workflow.

Verification commands:

- In `server`, run `node --test __tests__/businessAccount.test.js __tests__/businessCommerce.test.js __tests__/businessRequest.test.js __tests__/businessSourcingPricing.test.js`.
- In the repo root, run `node --test client/apps/platform/src/app/business/business-routes.test.cjs`.
- In each app, run `npm run type:check`. In admin, run focused tests for
  `src/config/route-roles.test.ts` and `src/app/shared/business-operations/queues.test.tsx`.
- Use disposable Mongo and test-mode payment credentials for an end-to-end smoke
  run covering registration, approval, sourcing, quote, deposit, balance,
  fulfilment and invoice. The current sandbox denied loopback server binding.

The design pass made the public bulk quote action primary and added dashboard
status filters and request section navigation for administrators. The first
procurement list upload can create a draft from the request title. A successful
upload leaves extracted suggestions out of the request until the buyer reviews
and adds them. Application submission waits for verification document actions
to finish. Available admin request transitions come from the request detail API.
The empty admin status filter preserves the normal queue of submitted requests.

The storefront test for first-upload and suggestion review runs with
`npm run test:shop -- src/app/business/_components/RequestBuilder.test.tsx`
from the platform app.

The storefront journey now runs from `/business` through `/business/register`
to `/business/requests` and `/business/dashboard`. The plural dashboard URL
redirects to the canonical route while preserving the valid organisation and
invitation. The requests page uses organisation-scoped server search,
status filtering, and pagination. Request and saved-list views are separate,
and authorised buyers can reuse a list or delete a draft there. After applying,
buyers can prepare a draft while review is pending. The dashboard links buyers
to quotes and payments that need their attention.

For conversion analysis, distinguish visits that click the bulk quote action
from submitted applications and submitted procurement requests. Those are
different milestones. This UI update adds no tracking events.

The dashboard now shows up to three current quotations by expiry and three
unpaid accepted quotations by age, alongside the full counts. Organization
scope applies on both the quotation and request. The quotation must match
the request's current or accepted version as appropriate. Payments display
the remaining amount after verified receipts. Dashboard links open the exact
quote version. A refresh reloads the dashboard summary and recent requests.

## Red-and-white storefront redesign

The public introduction, registration, dashboard, requests, purchasing list
and quotation views use the storefront's #b20202 accent, white surfaces and
neutral borders. Dashboard purchasing shortcuts stay within existing routes.
Its delivery queue reflects recorded fulfilment status and links to requests.

The shop, cards, product detail, header and cart use ProcurementContext to
stage catalogue products on the current device, scoped to signed-in user and
organisation. The draft editor supports a deliberate import and removes staged
copies only after the server saves them. Saved catalogue images come from the
canonical Product. The retail cart retains its original checkout behavior.
The request builder supports saved drafts, recurring delivery and a quote
submission with Request Best Price.

Attachment inputs accept batch selection, mobile camera photos and pasted text.
Originals are stored for manual review. Buyers can edit suggestions and select
catalogue candidates before adding rows. Picture extraction requires a working
AI provider. Supported images and PDF have an authenticated preview, and the
original can also be downloaded. Server operations preserve organisation and
approval checks. The existing quote workflow handles approval, revision,
payment and invoice printing. Fulfilment status appears on its request timeline.

Changed storefront files by area:

- Shared and dashboard: `BusinessUI.tsx`, `BusinessSession.tsx`, the private
  layout, `BusinessDashboard.tsx`, `OrganizationDashboard.tsx`,
  `DashboardPurchasing.tsx` and `DashboardActions.tsx`.
- Buyer journey: `business/page.tsx`, `BusinessApplication.tsx`,
  `OrganizationDocuments.tsx`, `BusinessRequests.tsx`,
  `RequestWorkspace.tsx`, `RequestBuilder.tsx`, `CataloguePicker.tsx`,
  `ProcurementItems.tsx`, `RequestAttachments.tsx` and `RequestSummary.tsx`.
- Commerce views: `BusinessQuotes.tsx`, `QuoteActions.tsx`,
  `QuoteDocument.tsx` and the Business print styles.
- Storefront integration: `GlobalProvider.tsx`, `ProcurementContext.tsx`,
  `ProcurementActions.tsx`, Header, product Card and Detail, shop query,
  shop grid and the existing cart page.
- API: BusinessRequest model, `businessRequest.routes.js`,
  `businessRequestAttachments.js` and `businessRequestCatalogue.js`.

Redesign verification passed 42 focused Business server tests, 25 storefront
component tests, 24 shop query tests, 12 checkout and quotation regressions,
and two route checks. Storefront type checking also passed. The full server
suite finished with 4,846 passing, 289 failing and 290 skipped. Failures
included local listener restrictions and stale banner route allowlist entries.
Attempts to start Next and bind the Express application locally returned
EPERM, so the signed-in journey and viewport screenshots remain unverified.

Procurement lines now follow the retail cart's thumbnail, product information,
quantity stepper and remove pattern. Packaging and sourcing options expand
per row. One thumbnail component handles catalogue search, draft and submitted
request images with object containment and a missing-image fallback. Copying
from the cart uses the same image selection as the cart, and old request
details resolve missing photos only from published canonical products.

The storefront procurement action now uses a single bordered control. A
staged product shows an inline list link and quantity with a separate add
button. The count in the header refers to distinct staged lines. The desktop
shortcut sits beside other shopping actions, and the mobile version stays
icon-sized. Eligible shoppers can include out-of-stock products from the
shop toolbar, using the same sourcing and pagination behavior as before.

The header procurement shortcut now uses an icon and count badge at every
breakpoint, with a text label available to assistive technology.

The requests index now has organisation-scoped shortcuts for drafts,
quotations, payments and deliveries. The customer API accepts allowlisted
request stages and searches request titles and product line names. The list
shows the saved request's status, product line count and requested delivery
date. Row actions open the relevant details, quotation, payment or fulfilment
section. Saved lists still use the existing draft-copy flow.

The request creation form starts with the title so buyers can upload a list
without backtracking. It uses the existing cart-style product rows, shows
staged products for the same organisation regardless of entry link, and
groups optional fields under purchasing preferences. Its summary shows live
product and attachment counts, links to quote requirements, and keeps draft,
shopping and quote actions together. A saved draft can have a blank delivery
address. An approved organisation can request pricing with product lines or
an original attachment once a delivery address is supplied.

Request creation mirrors the admin purchasing workflow for customer catalogue
browsing, Scan & Match review, and line ordering. The catalogue uses the
published storefront search and lets buyers add a size and quantity. The
scan uses organization-scoped attachments from file drops, selected files,
camera photos, or pasted text. Buyers can edit extracted details and select
catalogue matches before adding lines. Drag handles and move buttons update
the saved line order. Cross-device QR pairing remains an admin feature.

Business catalogue cards now follow the purchase builder's image-first
layout. They show availability, a live request quantity, expandable size
rows and inline quantity and removal controls. The mobile grid has two
columns. Search uses removable terms and matches any entered product name,
brand, SKU or barcode against the published catalogue.

Saved procurement draft attachments can be rescanned without uploading a
second copy. Scan review stays open when saving a draft on the creation page.
Quote submission and save-and-shop prompt the buyer to add pending suggestions
or keep the source files for review. Rescanning requires the same organisation
write permissions and rate limit as the initial upload.

The dashboard links purchasing totals to active requests, quotations and
delivery tracking. The overview returns named incoming deliveries from the
current organisation with customer-visible status and requested date. Buyers
can open the fulfilment timeline, jump to the full delivery or draft queue,
and review urgent quotes and payment balances above recent request activity.

Paid quotations' invoices now save and send from the admin request detail's
quotation section. The invoice page opens the shared export dialog with
download, print and email/WhatsApp send; the send posts the client-rendered
PDF to a new admin-only `invoice/send` route that refuses quotations without
a verified paid order. See [the resume spec](../superpowers/specs/RESUME-drinksharbour-business.md)
for the invoice save and send details and checks.

Sourcing line saves with a marketplace vendor no longer fail with the generic
"Some of the values submitted are invalid." — the sourcing model's integer
validators now treat explicit null as "no override", and the admin business
API surfaces which fields a 400 validation rejected. Quote cards print the
quotation in one click ("Print quote"), and the invoice page has a direct
"Print invoice" beside "Save or send invoice". The sourcing workspace dropped
its supplier search form and no longer renders a supplier-offer form for
marketplace vendor rows; "Prepare quotation" and "Quotation history" only
render once a quotation can be prepared or quotations exist. Manual sourcing
is now just platform cost + markup on the line — no supplier offers, fee
fields or pricing preview — and the server records the manual cost as a full
allocation so the line becomes quotable.

The request detail page was restructured into a header card with all actions
(refresh, print, send quotation, collapsible status form), a workflow stepper
(Review → Sourcing · n/m → Quotation → Payment → Fulfilment) and real
hash-synced tabs (Products, Sourcing, Quotations, History) that mount lazily
and preserve draft state across switches; see
[the design spec](../superpowers/specs/2026-11-28-request-detail-redesign-design.md).
Product names always display title-cased across the admin business screens
and the printed request/quotation/invoice documents — `nameCase` (in
`business-operations/ui.tsx`) capitalises each word at render time without
touching stored names, leaving proper capitalisation ("McAllan") and unit
suffixes ("70cl") intact.
The request header prints the procurement request and sends the current
quotation, and a blank delivery fee on a quote is priced by the published
zone rate for the business location. Quote decisions email the platform team
(accept/decline/revision, via `BUSINESS_OPERATIONS_EMAIL`), settled payments
email the buyer a confirmation with the order number or remaining balance,
and the customer quote document title-cases product names like the emailed
PDFs. Quote cards also generate staff KoraPay payment links
(`quote-payment-link.tsx` + `payments.paymentLink`) over the same shared
claim as the customer's dashboard checkout. Business emails and WhatsApp
messages use the branded house template (`businessEmails.js` over
`emailShell`) — summary tables, CTA buttons and WhatsApp-formatted text
instead of plain one-liners. Quotations print a clean `DHBQ-…` reference
instead of the internal id. Fulfilment steps email the buyer (branded order
updates from the admin status transitions) and the customer's fulfilment
timeline shows a Confirmed → Delivered progress strip. The email system's
logo is hosted, not base64-embedded, so every DrinksHarbour email is ~5 KB
instead of ~2.4 MB. Staff confirm out-of-band payments (bank transfer, cash,
POS, cheque) with "Record payment" on the quote card — audited, driving the
same order/request transitions as gateway settlements, and the buyer is
emailed. Gateway-rejected quotation charges self-heal on retry (same
reference, gateway confirms no charge), and staff can reset stuck attempts
from the quote card; large orders pay via the DH Wallet path or a recorded
bank transfer, since KoraPay caps online charges at ₦2M per transaction. Unregistered businesses
can be served from the /business-operations Orders queue ("New business
order") — the manual intake stamps `customerType: 'business'`, prints
Business Procurement documents and joins the intake list with a Business
badge. Walk-in procurement: staff create an unregistered business's request
from the requests queue ("New walk-in order") — a lightweight `walk_in`
BusinessAccount + request are created together and run the standard
sourcing → quotation → payment pipeline; staff can mark a sent quotation
accepted for the customer, and the request page gains a staff "Scan & match"
panel (upload/paste the supplier's list → catalogue matches → append lines
for sourcing). Walk-in lines source with open substitution — free-text names
match catalogue products and vendors; two gates that blocked the vendor save
(checkAllocation) and the quote draft (calculateQuote substitution) were
traced live and fixed. Only the business name is required on the walk-in
form. The buyer can also pay a quote straight from their funded DH Wallet
(`payments.payFromWallet`) — the designed path for orders above KoraPay's
per-transaction channel limit.

The public Business SEO pass gives `/business` a procurement-focused heading,
search snippet, social preview and Home → DrinksHarbour Business breadcrumbs.
`/bulk-drinks` links to Business for itemised quotes and keeps the case-buying
guide. Private registration, dashboard and request URLs remain excluded from
the sitemap and use the private layout's noindex directives.

Platform staff triage `/business-operations/requests` through counted stage
shortcuts, request/product/business search, and optional exact status or
recurring-supply filters. The list adapts to narrow screens with status and
delivery visible beside the request, and grid view uses the same records.
The detail return link restores validated queue filters and page. Keep the
existing `GET /api/business/admin/requests` scope and stage semantics when
changing the queue.
