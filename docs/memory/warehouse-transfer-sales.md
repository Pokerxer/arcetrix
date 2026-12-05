# Warehouse profit analysis

Implemented in Arcetrix Core on 2026-12-05. Open **Warehouses → [warehouse] → Analysis → Profit analysis**. The route uses the warehouse Analysis authorization and exact location scope. Tenant owners and admins can view costs and margin.

## Staff workflow

- The warehouse tab reuses the POS Order Analysis workspace. It includes saved searches, stacked grouping, measures and sorting, all chart modes, pivot rows and columns, heat map, CSV and Excel exports, and transaction drill-down. Warehouse analysis adds customer sales profit, transfer profit, sales source and destination dimensions, and a report period and currency. Drill-down links to the original POS order, Sales order, or transfer for document actions and printing. Saved searches are scoped to each warehouse.
- POS widgets use the available posted warehouse activity. The payment and cashier widgets use receipt data where recorded, with internal transfers identified by their own payment classification. Returns remain dated events and support drill-down on negative pivot values.
- **Sell to warehouse** opens the existing transfer form with the source prefilled, the wholesale price mode selected, and **Record as an internal sale** checked. Staff select the destination and edit the transfer price before sending. Dispatch, receipt, and return actions use the existing workflow.
- The report includes paid POS order lines from this location and posted Sales order fulfillments. A POS receipt linked to a Sales order owns that sale. It also includes outgoing internal sales and priced legacy transfer receipts. An ordinary stock transfer created under the new flow is identified explicitly and contributes no sale.
- For a bottle received at ₦12,000 from source stock costing ₦10,000, the source sees ₦2,000 gross profit and a 16.7% margin. If ten units are dispatched and eight received, the report counts eight. Returns produce dated negative entries credited to the source and costed against the original receipt.

## Reporting rules and maintenance

- `GET /api/warehouses/:id/profit-analysis` uses the authenticated tenant and source warehouse. Date filters use Africa/Lagos. Monetary values are integer minor units. The standard report response retains its pagination. The warehouse POS workspace requests `view=workspace` and receives the full event set for the selected period and currency, so filters, charts, pivot, exports, and drill-down use the same dataset. A period above 100,000 entries requires a narrower range.
- `warehouseProfitRows.js` reuses POS net merchandise and return attribution, and uses the receipt-time `vendorPriceAtPurchase` from POS. Manual Sales fulfillments record the existing standard unit cost at posting. These sales figures use the corresponding saved sales cost basis.
- `postTransferReceipt.js` saves private source batch costs in the same transaction as each receipt. Receipt retries reuse the existing request ID. The report uses saved line terms after discounts and excludes delivery charges and tax from merchandise profit. The destination's existing payable, landed stock valuation, and inventory-return workflow continue to use their own records. The report allocates transfer returns against older applicable receipt quantities first.
- Missing or incomplete cost records keep their reported revenue and units. Profit and margin cover entries with usable cost and show a warning for incomplete coverage. Earlier transfers and manual Sales fulfillments may lack source costs. Foreign-currency transfers show sales value with unavailable profit because warehouse batches lack source currency evidence.
- Manual Sales returns use the recorded inventory movements to date and identify returns. New movement records preserve the originating sales line ID. Linked POS returns use the existing return-quantity attribution and dated movement evidence when available. Older undated POS return records are attributed to the original receipt date.

See [session handoff](../superpowers/specs/RESUME-warehouse-transfer-sales.md).


## Tax reporting

Warehouse Profit Analysis shows tax recorded, tax attributable to returned units, and net tax for customer sales and warehouse transfers. Its display follows the report date, currency, product, and source filters. The Tax measure carries the same values to charts and pivot exports, and transaction drill-down displays tax on each entry and item.

New transfer receipts save the allocated tax in minor units alongside received quantity. Older transfer receipts use the saved transfer price, discount and rate. POS receipts and direct Sales orders use their saved line tax. Partial receipts and returns allocate by cumulative quantity so rounding reconciles with the original tax. The tax-on-returns column shows the original transaction tax allocated to returned units.
