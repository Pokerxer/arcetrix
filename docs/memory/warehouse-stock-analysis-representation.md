# Warehouse stock analysis — how data is represented (2026-12-07)

Applies to `/warehouses/analysis` and the per-warehouse Current stock report
(`client/apps/admin/src/app/shared/warehouses/warehouse-analysis*`). Resume:
[RESUME-warehouse-stock-analysis-representation](../superpowers/specs/RESUME-warehouse-stock-analysis-representation.md).

Rules (each has a regression test in `warehouse-analysis/representation.test.ts`,
`stacked-chart.test.tsx` or `pivot-layout.test.tsx`):

- **Stock value = carrying value.** `rowStockValue(r)` uses the server's
  batch-based `stockValue` (same figure the Inventory pages show) and falls
  back to `currentQuantity × costPrice` only when it is missing. KPIs, charts,
  pivot, widgets and the drill drawer all use it. `costPrice` alone is the
  *next issue* cost, not what the stock is carried at.
- **Identity is the id, not the name.** Warehouse buckets key by `warehouseId`,
  product buckets by `subProductId`. Same-named buckets get a suffix
  (`· SKU` for products, `· #abcd` otherwise) via `distinctLabels`, so Recharts
  category axes and legends never merge two entries.
- **Ordinal dimensions keep natural order** (Stock Status: In → Low → Out;
  Expiry: Expired → No Expiry) in bars, series and pivot rows/columns unless
  the user picks an explicit sort. Everything else is largest first.
- **Status rule is shared with /notifications** — see
  [stock-status-rule](./stock-status-rule.md) (out = nothing on hand; low uses the
  effective minimum chain).
- **"In Stock" filter = Stock Status "In Stock"** (excludes low and out), so
  filter results and the status grouping agree.
- **One compact number scale** (`fmtShort`): 1.22B / 93.1M / 1.5K, three
  significant digits. Never `1220.0M`; never 1,500 → `2K`.
- **Stacked charts:** one `<Cell>` per row per series, always — Recharts pairs
  Cells with rows by position, so skipping zero segments sent clicks to the
  wrong row. At most 8 series are drawn (`limitSeries`; the tail folds into
  "N others"); an HTML legend names every drawn series; the table keeps all.
  Row `__total__` is aggregated over the bucket (SKU count is not additive).
- **Colours carry meaning:** `bucketColor` gives status/expiry buckets the
  same colours as the widgets (green in stock, gold low, red out/expired);
  "others" is grey; other buckets cycle the palette.
- **Pivot layout** (`warehouse-analysis/pivot-layout.ts`) is the single model
  for the table and the CSV/Excel exports: rows nest to 3 levels, columns to 2
  (an expanded column shows its children then its own subtotal), the grand
  Total column is last and one Total row (sticky) closes the table. Share %
  appears only in the row Total column. Exports write raw numbers (Excel) and
  guard spreadsheet formulas.
- **Pivot rows follow the Sort menu** (value / name / lines, at every row
  level); with no sort they use the default order above. Columns always use
  the default order.
- **Product page uses the same rules.** `/warehouses/product/[id]` and the
  sub-product Locations tab go through `product-stock-helpers.ts`. Server
  stock-by-warehouse rows carry `stockValue`. Stocked locations count only qty > 0.
  The Locations memo must depend on `filterText`. See
  [RESUME-warehouse-product-page](../superpowers/specs/RESUME-warehouse-product-page.md).
