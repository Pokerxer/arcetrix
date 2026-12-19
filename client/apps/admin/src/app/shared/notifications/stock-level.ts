// The shared stock-status rule (server/services/stockLevel.js), client side.
// /notifications and /warehouses/analysis must call the same lines out/low:
//   out = nothing on hand (onHand ≤ 0). Fully reserved stock is low, not out.
//   low = available (on hand − reserved) ≤ the line's minimum (`threshold`,
//         already resolved by the server: automatic → line → product → tenant → 10).
// Older responses without `onHand` fall back to `available ≤ 0` for out.
import type { InsightLine } from '@/services/notificationInsights.service';
import {
  STATUS_COLOR,
  STOCK_STATUS_LABEL,
} from '@/app/shared/warehouses/warehouse-analysis-helpers';

const known = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

type StockFacts = Pick<InsightLine, 'available' | 'onHand' | 'threshold'>;

export function isOutOfStock(line: StockFacts) {
  if (known(line.onHand)) return line.onHand <= 0;
  return known(line.available) && line.available <= 0;
}

export function isBelowMinimum(line: StockFacts) {
  return (
    known(line.available) &&
    !isOutOfStock(line) &&
    line.available <= (line.threshold ?? 0)
  );
}

/** Same words and colours as the warehouse analysis charts and widgets. */
export const STOCK_LEVEL_LABEL = STOCK_STATUS_LABEL;
export const STOCK_LEVEL_COLOR = {
  out: STATUS_COLOR[STOCK_STATUS_LABEL.out],
  low: STATUS_COLOR[STOCK_STATUS_LABEL.low],
  in: STATUS_COLOR[STOCK_STATUS_LABEL.in],
  // Not stock levels in the analysis; kept distinct but in the same family.
  risk: '#a8512e',
  unknown: '#a39e95',
} as const;
