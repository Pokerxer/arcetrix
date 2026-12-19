# Stock status — one rule for /warehouses/analysis and /notifications (2026-12-15)

Code: `server/services/stockLevel.js` (server) and
`client/apps/admin/src/app/shared/notifications/stock-level.ts` (client).
Tests: `server/__tests__/stockLevel.test.js` (includes "analysis flags and
notification stock agree on the same line"), `notifications/stock-level.test.ts`.

- **Out of Stock** = nothing on hand (`currentQuantity ≤ 0`). Fully reserved stock is
  **Low Stock**, not out.
- **Low Stock** = available (on hand − reserved, never below 0) ≤ effective minimum.
- **In Stock** = everything else. /notifications also has Stockout risk and Stock unknown.
- **Effective minimum**, first that applies: fresh automatic minimum → stock line
  `minStockLevel` (> 0) → product (`SubProduct`/`Size`) `lowStockThreshold` (0 is valid)
  → tenant `warehouseSettings.lowStockThreshold` → 10.
- `computeStockFlags` (analysis) and `normalizeStock` (notifications) both use it.
  Callers of `computeStockFlags` must pass `productThreshold`; the warehouse service
  populates `subProduct.lowStockThreshold` for that. Flags now also return
  `lowStockThreshold` and `minimumSource`.
- Notification plan lines carry `onHand`; the client decides out by `onHand`, falling
  back to `available ≤ 0` for older responses.
- Labels and colours come from `warehouse-analysis-helpers.ts`
  (`STOCK_STATUS_LABEL`, `STATUS_COLOR`); the notification card badge shows the
  colour as a dot.
- Unchanged on purpose: restock urgency and "0 days cover / depleted" still use
  *available* stock, because reserved units cannot be sold. `belowReorder` still uses
  the reorder point.
