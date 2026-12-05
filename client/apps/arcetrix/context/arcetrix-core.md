---
name: arcetrix-core
description: Arcetrix Core — the business management SaaS; its functional areas, workspaces, and who it serves.
type: context
---

# Arcetrix Core

**The business management software.** Owners and staff log in to manage products,
stock, sales, and day-to-day operations. Sold as a standalone subscription; also the
operational backbone behind DrinksHarbour vendors and Arcetrix-managed websites.

**Serves:** beverage businesses, retailers, wholesalers, showrooms, and any business
that manages products or takes orders.

## Functional areas

| Area | Covers |
|---|---|
| Products and pricing | Product info, images, sizes/variants, barcodes, pricing by unit or pack |
| Inventory and locations | Stock per warehouse or shop, stock movements, availability per sales channel |
| Sales and orders | Quotations, sales orders, order status, invoicing, fulfilment workflows |
| Point of sale | In-store sales and barcode scanning, access scoped to the staff member's shop |
| Customers and reporting | Customer records, sales history, owner-level reports across operations |
| Staff and permissions | Business accounts, staff roles, access by location and function |

## Workspaces

Each business has its own workspace. Typical uses:

- **Wholesaler** — purchasing, inventory, invoicing.
- **Retailer** — shop sales and online orders.
- **Showroom** — catalogue, availability tracking, quotations.

## Channels Core connects to

- **DrinksHarbour** — vendor publishes an approved selection; marketplace orders are
  processed in Core. See [drinksharbour.md](drinksharbour.md).
- **Managed websites** — site shows what's approved for that channel; orders and quote
  requests flow back into Core. See [website-service.md](website-service.md).
- **Shop POS** — built in.

Core records which channel each sale came from and records or reserves stock at the
relevant location.


## Core public pages and enrollment

`/core/` is the product overview, module directory, pricing preview and demo entry point.
The four `/core/features/{sell,stock,money,people}/` pages carry the individual module
screenshots and details. The overview and detail pages retain `#module-<id>` links.
For the feature and pricing data, update `src/content/core.ts`.

Demo links use `/contact/?interest=core`. On the overview, the Core demo dialog can
prepare a message for email or WhatsApp. Visitors can compare all plans at
`/pricing/#core` and ask about a specific plan with `plan` in the contact URL.
Workspace billing managers review and pay their quotes from Settings → Billing.
The Arcetrix marketing checkout is for website services. DrinksHarbour vendor
registration is a separate application for eligible beverage businesses.
