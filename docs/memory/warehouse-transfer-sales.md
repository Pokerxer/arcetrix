# Warehouse profit analysis

Implemented in Arcetrix Core on 2026-12-05. Open **Warehouses → [warehouse] → Analysis → Stock & profit**, then select **Profit & tax**. The route uses the warehouse Analysis authorization and exact location scope. Tenant owners and admins can view costs and margin.

## Staff workflow

- The profit section reuses the POS Order Analysis workspace. It includes saved searches, stacked grouping, measures and sorting, all chart modes, pivot rows and columns, heat map, CSV and Excel exports, and transaction drill-down. Warehouse analysis adds customer sales profit, transfer profit, sales source and destination dimensions, and a report period and currency. Drill-down links to the original POS order, Sales order, or transfer for document actions and printing. Saved searches are scoped to each warehouse.
- POS widgets use the available posted warehouse activity. The payment and cashier widgets use receipt data where recorded, with internal transfers identified by their own payment classification. Returns remain dated events and support drill-down on negative pivot values.
- **Sell to warehouse** opens the existing transfer form with the source prefilled, the wholesale price mode selected, and **Record as an internal sale** checked. Staff select the destination and edit the transfer price before sending. Dispatch, receipt, and return actions use the existing workflow.
- **Search → Custom Range** sets the server report dates and currency. The default is the past calendar year through today in Lagos time. The date chip opens the settings, and saved searches retain the report dates and currency. Refresh reloads the applied range.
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

The **Net tax** widget is in the report summary above Graph and Pivot. It opens a right-hand sidebar with tax recorded, tax reversed on returns, and net tax. Group the amounts by sales source, product, or destination warehouse. All totals follow the active filters, and selecting the Tax measure affects charts and exports. Transaction drill-down displays tax on each entry and item.

The other summary widgets open the same sidebar with the selected metric. Warehouse totals break down by sales source, customer sales profit by payment method, and transfer profit by destination warehouse. POS Order Analysis groups its widget breakdowns by payment method and labels recorded receipt tax **Tax Collected**.

New transfer receipts save the allocated tax in minor units alongside received quantity. Older transfer receipts use the saved transfer price, discount and rate. POS receipts and direct Sales orders use their saved line tax. Partial receipts and returns allocate by cumulative quantity so rounding reconciles with the original tax. The tax-on-returns column shows the original transaction tax allocated to returned units.

## Reconciliation example

An internal transfer with a ₦100,000 source cost, a ₦115,000 pre-tax price, and 7.5% tax records ₦115,000 merchandise revenue, ₦8,625 tax, and ₦123,625 including tax. Gross profit is ₦15,000 and gross margin is 13.04%. A full return reverses the original revenue, tax, and known cost.

### Source costs for unbatched and historical transfers

Receipt posting keeps the actual source lot costs where they exist. Gaps use the latest costed stock receipt at the sending warehouse or the configured standard cost at posting. The historical report can use a recorded source receipt for the same product and size, dated on or before the transfer receipt. These substitute costs are flagged as estimates. Historical reporting uses dated evidence and leaves unsupported costs unavailable. The warehouse transfer drill-down shows source cost and gross profit by product.

POS uses the unit cost recorded on its receipt and direct Sales uses the unit cost saved at fulfillment. Transfer profit uses the source valuation rules above. The report keeps profit unavailable when the available evidence cannot cover the transfer quantity or its currency cannot be reconciled to the source cost.

Warehouse product filters resolve category, subcategory, and brand from the current catalogue using transaction item identities, including events for archived and sold-out listings. Combined product filters match an individual line. Summary widgets, charts, pivot cells, and drill-down totals apply the same selection. Saved searches include custom date bounds and the third grouping. The active report period and currency describe the figures on screen.

Product grouping uses the recorded product and size identifiers when available. Renamed products share a group named from the latest event in the loaded period. Transaction details retain the name recorded on each receipt.

Partial refunds and returns use cumulative minor-unit allocation. POS merchandise revenue uses a pre-tax basis before allocating refunds. Reported cash settlement, tax adjustments, and merchandise deductions each follow their own recorded values. The report withholds figures for an active request until its warehouse, period, currency, and sign-in context match the completed response.
