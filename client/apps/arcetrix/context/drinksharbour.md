---
name: drinksharbour
description: DrinksHarbour — Arcetrix's beverage marketplace; roles of shoppers, vendors, and the marketplace, and how it connects to Core.
type: context
---

# DrinksHarbour

**Arcetrix's customer-facing beverage marketplace.** Shoppers discover and buy drinks;
beverage vendors reach customers beyond their own stores. Site: https://www.drinksharbour.com

## Roles

- **Shoppers** — browse drinks, choose sizes or packs, place orders, get support
  through DrinksHarbour.
- **Vendors** — manage the catalogue, prices, and stock they make available to the
  marketplace; fulfil orders from locations that can serve them.
- **DrinksHarbour (operator)** — runs the marketplace, customer checkout and payment,
  coordinates marketplace orders and customer support.

## Connection to Arcetrix Core

Core is the operational connection, not the marketplace itself:

1. Vendor maintains product info, sizes, prices, and stock in Core.
2. Vendor publishes an **approved selection** to DrinksHarbour (can differ in products,
   prices, and fulfilment locations from other channels).
3. Marketplace orders are processed by the vendor through Core.
4. **DrinksHarbour remains the customer-facing brand** throughout the purchase;
   marketplace customers get order updates through DrinksHarbour.

## Vendor terms (owner decision, 2026-12-08)

- Vendors **choose one of two arrangements** (`Tenant.revenueModel`):
  - **Commission** (`commission`): the vendor sets the shopper price, and DrinksHarbour
    keeps 13% on Free trial and Starter, 11% Growth, 10% Pro, 9% Enterprise and Venue.
    The rate falls as the vendor's Core plan rises. Source: `commissionRate` in
    `server/config/erm-plans.js`, also public in the drinksharbour.com vendor FAQ.
  - **Markup on cost** (`markup`): the vendor is paid their recorded cost plus an
    agreed markup, and DrinksHarbour adds its own margin to set the shopper price
    (`server/utils/pricing.js`). The markup percentage is agreed per vendor: never
    quote one.
- `selling_price_markup` also exists in the server, but it is not advertised.
- Site copy: `src/content/drinksharbour.ts` and `/drinksharbour/#commission`.
- Keep commission off the Core plan cards (`core.ts`). It belongs on the DrinksHarbour page.

Copy rule: the vendor-management software is **Arcetrix Core**, not "DrinksHarbour
software".
