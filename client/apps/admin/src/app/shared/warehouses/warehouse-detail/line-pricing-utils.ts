// Pure helpers for the drawer's "Cost & price at this warehouse" section.
// Which figure is used is always reported (basis), so the UI can say whether a
// number is this warehouse's own or the product's general fallback.
import type {
  CostHistoryEntry,
  WarehouseLinePricing,
} from '@/services/warehouseLinePricing.service';

export type CostBasis = 'last' | 'lots' | 'product';
export type PriceBasis = 'last' | 'list';

export interface PricingSummary {
  unitCost: number;
  costBasis: CostBasis;
  unitPrice: number;
  priceBasis: PriceBasis;
  /** Last sale − last cost (or their fallbacks). */
  margin: number;
  marginPct: number | null;
  /** On hand × average cost of the open lots (falls back to unitCost). */
  stockValue: number;
  stockValueBasis: 'lots' | CostBasis;
}

const positive = (v: number | null | undefined): v is number =>
  v != null && Number.isFinite(v) && v > 0;

/**
 * Headline figures are the LAST ones (user decision 2026-12-07):
 * cost = last priced arrival here → open-lot average → product cost;
 * price = last sale here (customer or internal-sale transfer, ex tax) → list price.
 * Stock value stays on the open-lot average — that is what the stock carries.
 */
export function pricingSummary(
  pricing: WarehouseLinePricing | null,
  listCost: number,
  listPrice: number,
  onHand: number
): PricingSummary {
  const last = pricing?.cost.last?.unitCost;
  const lots = pricing?.cost.averageCost;
  const [unitCost, costBasis]: [number, CostBasis] = positive(last)
    ? [last, 'last']
    : positive(lots)
      ? [lots, 'lots']
      : [listCost, 'product'];
  const sold = pricing?.sales.lastSale?.unitPrice;
  const [unitPrice, priceBasis]: [number, PriceBasis] = positive(sold)
    ? [sold, 'last']
    : [listPrice, 'list'];
  const margin = unitPrice - unitCost;
  const [valueCost, stockValueBasis] = positive(lots)
    ? [lots, 'lots' as const]
    : [unitCost, costBasis];
  return {
    unitCost,
    costBasis,
    unitPrice,
    priceBasis,
    margin,
    marginPct: unitCost > 0 ? (margin / unitCost) * 100 : null,
    stockValue: onHand * valueCost,
    stockValueBasis,
  };
}

export interface CardPrices {
  /** null = no cost recorded at this warehouse. */
  cost: number | null;
  costBasis: 'last' | 'lots' | null;
  sell: number;
  sellBasis: PriceBasis;
}

/** Grid card: last cost (lot average fallback) and last sale (list fallback). */
export function cardPrices(
  lastCost: number | null | undefined,
  lotAverage: number | null | undefined,
  lastSale: number | null | undefined,
  listPrice: number
): CardPrices {
  const [cost, costBasis]: [number | null, CardPrices['costBasis']] =
    positive(lastCost)
      ? [lastCost, 'last']
      : positive(lotAverage)
        ? [lotAverage, 'lots']
        : [null, null];
  return positive(lastSale)
    ? { cost, costBasis, sell: lastSale, sellBasis: 'last' }
    : { cost, costBasis, sell: listPrice, sellBasis: 'list' };
}

export const COST_SOURCE_LABEL: Record<CostHistoryEntry['source'], string> = {
  purchase: 'Purchase',
  opening: 'Opening stock',
  transfer: 'Transfer in',
};

/** "TRF-0012" from "Transfer TRF-0012" / "Return of transfer TRF-0012". */
export function transferNumberOf(reference: string): string | null {
  const match = /^(?:Return of )?transfer\s+([A-Za-z0-9][\w-]*)\s*$/i.exec(
    reference.trim()
  );
  return match ? match[1] : null;
}

/** Signed change against the previous (older) entry; null for the oldest. */
export function costChanges(
  history: CostHistoryEntry[]
): (number | null)[] {
  return history.map((entry, i) =>
    i + 1 < history.length ? entry.unitCost - history[i + 1].unitCost : null
  );
}
