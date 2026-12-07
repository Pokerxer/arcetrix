# Warehouse cost & selling price per product (2026-12-07)

**Status:** built and browser-verified on WH-002 against live data (read-only). UNCOMMITTED.

## What the user sees
- `/warehouses/[id]` grid cards: a line **"Cost ₦X · Sells ₦Y"** — Cost = this
  warehouse's own unit cost (`warehouseUnitCost`), "not recorded" when no open lot
  has a cost; Sells = list price. Clicking anywhere on the card (or Enter/Space on
  its header) opens the details drawer; the Batches/Adjust/Transfer buttons stop
  propagation so they keep their own action.
- Drawer → Overview → **"Cost & price at this warehouse"** (replaced the old
  product-level "Pricing & value"): warehouse cost, selling price, last cost with
  its PO / transfer link, list price, sold to customers (30d), sold by transfer
  (30d), last sold, margin per unit, stock value (on hand × warehouse cost). Each
  headline figure says which basis it used.
- Drawer → History → **"Cost history · this warehouse"** above the movement list:
  every priced arrival (Purchase / Opening stock / Transfer in), newest first, with
  the ▲/▼ change against the previous arrival.

## Where the numbers come from (server)
- `GET /api/warehouses/:id/line-pricing?subProduct=&size=` →
  `server/services/warehouseLinePricing.js` (controller
  `warehouseLinePricing.controller.js`). Tenant from JWT; warehouse must belong to
  the tenant; every query filters tenant + warehouse + subProduct + size.
- **Warehouse cost** = open `WarehouseBatch` lots weighted by units on hand
  (`services/warehouseLotCost.js`, shared with the stock list). Lots with no cost are
  reported as `uncostedUnits`, never averaged in as zero.
- **Cost history** = `InventoryMovement` priced arrivals (`purchaseCostFilter` from
  `transferSourceCost.js`), fully returned transfers dropped via
  `dropReturnedArrivals`, non-NGN or other-tenant POs dropped — the same records the
  transfer pricing uses. NOT `WarehouseMovement`: PO receipts there carry no
  `unitCost` (604 "PO Receipt: …" rows have none).
- **Selling price** = Warehouse Profit analysis rows (`getWarehouseProfitAnalysis`,
  `channel: 'all'`, `view: 'workspace'`, last 30 Lagos days) for the line: POS + Sales
  orders (customers) and internal-sale transfers (how a distribution warehouse like
  WH-002 sells). Net of refunds/returns, ex tax. ~1.5 s per drawer open on Atlas.
- Fallbacks in the UI (`line-pricing-utils.ts → pricingSummary`): cost lots → last
  arrival → product cost; price actual average → list price.

## Files
Server: `services/warehouseLinePricing.js`, `services/warehouseLotCost.js`,
`controllers/warehouseLinePricing.controller.js`, route in `routes/warehouse.routes.js`,
`warehouseUnitCost` added to `getWarehouseStock` rows in `services/warehouse.service.js`,
test `__tests__/warehouseLinePricing.test.js` (5).
Admin: `services/warehouseLinePricing.service.ts`, `warehouse-detail/line-pricing-section.tsx`,
`line-pricing-format.tsx`, `line-pricing-utils.ts` (+ `.test.ts`, 5), `cost-history-list.tsx`,
edits to `subproduct-inventory-drawer.tsx`, `stock-card.tsx`, `warehouseStock.service.ts`.

## Verification
Server suite 5,390 pass / 94 fail (= the known missing local Mongo replicas baseline).
Admin warehouse-detail vitest 15/15; admin tsc: no errors in changed files.

## Not done / ideas
- Table view rows still open the drawer from the name/eye button only; no cost column.
- No per-warehouse selling price exists in the data model — "Sells" on the card is the
  list price; the drawer shows what was actually achieved.

## 2026-12-07 — Returned transfers no longer keep their cost in the lot
User asked why WH-002 Sunblessed Vinho Branco showed ₦6,043.24 after one purchase at ₦6,000:
TRF-2026-000016 brought 12 bottles in at ₦9,675 (landed), they merged into the PO-000001 lot,
then the transfer was returned — the quantity left but the blended cost stayed.
User decision: **if returns were made, the new cost of the transfer or purchase shouldn't hold.**
- Code (UNCOMMITTED): `batch.service.js` `unblendedUnitCost` + `transferBatchesFefo({ removedUnitCost })`;
  `stockTransferReturn.js` now passes `removedUnitCost` (arrival landed cost) instead of
  `destUnitCost`, so the holding lot unblends and the origin lot keeps its own cost.
  Tests: `batch.transferRevalue.test.js` (+2), `stockTransferReturn.test.js` updated.
- Data: `server/scripts/repair-returned-transfer-lot-costs.js` (dry run default, `--apply`).
  Dry run: 16 WH-002 lots (TRF-000016) reset to their PO-000001 cost, stock value −₦539,123.53.
  45 lots listed for review, not changed: 1 WH-002 lot took in extra units (318 vs 300+6); 44 WH-001
  lots from TRF-2026-000031 have no PO (they arrived by transfer) — need a transfer-based rule.
  **APPLIED 2026-12-07 with user approval:** 16 lots updated; re-run dry run shows 0 left (45 review unchanged).
- The 45 review lots, settled 2026-12-07 (same script, new rules in `services/returnedLotCost.helpers.js`,
  tests `__tests__/returnedLotCost.helpers.test.js`):
  - 40 WH-001 lots: TRF-2026-000031 created each on 11-15, the full return on 11-16 took it back to 0
    (WH-003 lot inits prove it: e.g. PO 288 + 12 returned = 300), and every later arrival was priced —
    `mergedUnitCost(0, …)` takes the incoming price, so the returned transfer has no weight. No write.
  - 4 WH-001 lots were created 12-03/12-04, after the return — never held those units. No write.
  - WH-002 `SKU-J8TAVB-75CL-Y62IQ4Z-20260823-001`: the "extra" 12 units are TRF-2026-000009
    (WH-001 → WH-002 @ ₦6,656.40, not returned — legitimately in the cost). TRF-000016 merged 6 @ ₦13,312.80
    at 246 on hand; only outflows since the return, lot == stock (168), so unblend from 252:
    ₦6,378.22 → ₦6,209.08 (stock value −₦28,415.52). **APPLIED 2026-12-07 with user approval** (1 lot).
  - Unblending is NOT idempotent (reads the current cost): applied unblends are listed in the script's
    `APPLIED_UNBLENDS` and never repeated. Re-run dry run: 0 to reprice, 45 verified, 0 review.
- Vendor returns: fixed separately, see next section.

## 2026-12-07 — Vendor returns now leave their lot and take their cost out
Before: `vendorReturn.stock.js` deducted WarehouseStock but never touched WarehouseBatch, so a
purchase returned to the vendor stayed in its lot (lot qty > stock) and any blended cost stayed.
- Code (UNCOMMITTED): `applyVendorReturnStock` depletes lots per line — the returned PO's lots first
  (`sourcePO`, `poNumber`, or a batch number the PO received into: `items.receivedBatchNumber` /
  `partialReceipts.items.batchNumber`), then FEFO over the rest; quarantined lots never. On PO lots
  the PO line's `unitCost` (fallback: the return line's `unitPrice`) is unblended with
  `unblendedUnitCost`; FEFO-fallback lots keep their own cost (they never held this PO's price).
  Each depletion is stored on `VendorReturn.batchAllocations` (new schema field — strict Mongoose
  would drop it otherwise). `reverseVendorReturnStock` restores exactly those lots: the exact
  pre-return cost if the lot is untouched, else re-blends with `mergedUnitCost`. Returns confirmed
  before this fix have no allocations, so cancelling them never touches lots. A lot shortfall is
  left as untracked slack (no throw); a lot drained by a concurrent sale is skipped, not half-applied.
  Optional `session` in the options object is passed through (controller has none today).
  Tests: `__tests__/vendorReturn.stock.test.js` (19, +9 lot tests).
- Live audit (read-only): 3 returns / 7 `return_out` lines (RET-2026-00001..00003). Every line's lots
  exceeded stock by exactly the returned qty; **no blended costs** (each lot = one PO receipt).
- Data: `server/scripts/repair-vendor-return-lots.js` (dry run default, `--apply`): 7 lots → 0, all
  costs unchanged; stores `batchAllocations` on the returns. Lagavulin (RET-00001, PO-000008): the
  PO-000008 lot was already 0, so the 2 units come off the PO-000009 lot (FEFO fallback).

## 2026-12-07 (later) — LAST cost / LAST sale + pack quantities (supersedes the averages above)
User: "the cost should be last cost and sales should be last sales, and properly indicate
quantity in packs too using the pack size of that size." Browser-verified on WH-002, UNCOMMITTED.

- **Card "Cost"** = this warehouse's last priced arrival (`row.lastCost`, from the stock list);
  falls back to the open-lot average (tagged "avg"), else "not recorded". Hover shows reference + date.
- **Card "Sells"** = last sale here (customer sale or internal-sale transfer, net ex tax); no sale
  in the last year → list price with a "list" tag. Grey while loading.
- **Drawer headlines**: Warehouse cost = last cost (→ lot average → product cost); Selling price =
  last sale (→ list). Margin per unit = last sale − last cost, labelled. "Average cost (on hand)"
  and the 30-day sold averages stay as secondary rows. Stock value = on hand × **average lot cost**,
  labelled as such.
- **Packs** (`warehouse-detail/pack-qty.ts`, Size.`unitsPerPack`): card + drawer On hand / Reserved /
  Available ("88 packs", "3 packs + 1"), last cost / last sale / sold rows, cost history, batches,
  movement rows. Nothing extra when unitsPerPack is missing/1 or the quantity is under one pack.

### How it is batched (never one request per card)
- `services/warehouseLastPrices.js`:
  - `lastCostsByLine(tenant, warehouse)` — ONE `InventoryMovement.aggregate` (tenant + warehouse +
    `purchaseCostFilter`, newest 5 arrivals per line), one tenant-scoped `PurchaseOrder` lookup for
    currency, `dropReturnedArrivals`, then `costHistory` rules → newest valid per line. Called inside
    `getWarehouseStock` → rows carry `lastCost` (CostHistoryEntry | null). Uses index
    `tenant_1_warehouse_1_createdAt_-1`; ~1 s warm from this Mac to Atlas (271 docs examined WH-002).
    Invalid ids → empty Map (keeps mocked unit tests off the DB).
  - `getWarehouseLastSales(tenant, warehouse)` — ONE Warehouse Profit analysis run over
    `LAST_SALE_DAYS` = 365 (cost is the same as 30 days, ~1.6 s), `lastSaleOf` per line.
    Route `GET /api/warehouses/:id/last-sales` (`controllers/warehouseLastSales.controller.js`),
    loaded once by `use-warehouse-detail.ts` after the stock list so the grid isn't blocked.
- `warehouseLinePricing.js` (drawer) now also fetches 365 days: `sales.lastSale` can be older than a
  month, while totals (`soldPrice(..., since)`) still cover the last 30 Lagos days.
- Admin: `line-pricing-utils.ts` (`pricingSummary` rewritten, `cardPrices` new), `pack-qty.ts`,
  `services/warehouseLinePricing.service.ts` (`getWarehouseLastSales`, `LastSale`),
  `warehouseStock.service.ts` (`lastCost`, `size.unitsPerPack`).

### Verification
Server: `warehouseLastPrices.test.js` (3) + `warehouseLinePricing.test.js` (6); full suite 5,416 pass /
94 fail (baseline). Admin vitest warehouse-detail 19/19 (pack-qty + cardPrices + pricingSummary);
`tsc --noEmit`: no errors in changed files. Other failures in `warehouses/` are all in
`warehouse-location-analysis/profit-analysis.test.tsx` (another session's area, not touched here).
Browser WH-002: Poliphonia Reserve Vinho Tinto — Cost ₦13,600 (PO-000001) · Sells ₦27,200
(TRF-2026-000033), 18 = 3 packs; Tapada do Barao Tinto — ₦6,752 · ₦12,153.60, 528 = 88 packs.

### Noticed, not fixed
Poliphonia Reserve at WH-002: open lots hold 19 units while the stock line says 18 (drawer "Average
cost (on hand) · 19 units"). Lot/stock drift, separate from this change.
