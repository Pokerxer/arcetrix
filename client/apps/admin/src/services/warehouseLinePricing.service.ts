// services/warehouseLinePricing.service.ts
// One stock line's cost and selling price at ONE warehouse
// (server: GET /api/warehouses/:id/line-pricing, services/warehouseLinePricing.js).
import { readJson, readError } from './response';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export type CostSource = 'purchase' | 'opening' | 'transfer';

export interface CostHistoryEntry {
  id: string;
  source: CostSource;
  unitCost: number;
  quantity: number;
  reference: string;
  purchaseOrderId: string | null;
  date: string;
}

export interface WarehouseLinePricing {
  cost: {
    /** Weighted average of the lots still holding stock here; null when none are costed. */
    averageCost: number | null;
    costedUnits: number;
    uncostedUnits: number;
    last: CostHistoryEntry | null;
    history: CostHistoryEntry[];
  };
  sales: {
    /** Window of the sold totals below. */
    days: number;
    /** Window the last sale is looked up in (longer than `days`). */
    lastSaleDays?: number;
    /** All channels together: net of refunds/returns, discounts applied, excluding tax. */
    unitsSold: number;
    netRevenue: number;
    averagePrice: number | null;
    /** POS + Sales orders. */
    customers: SoldTotals;
    /** Internal-sale transfers to other locations (how a distribution warehouse sells). */
    transfers: SoldTotals;
    lastSale: LastSale | null;
  };
}

/** Newest sale at this warehouse: net ex tax unit price. */
export interface LastSale {
  unitPrice: number;
  quantity: number;
  date: string;
  reference: string;
  documentType: 'pos' | 'salesOrder' | 'transfer';
  documentId: string | null;
  destination: string | null;
}

export interface WarehouseLastSales {
  days: number;
  /** Keyed `${subProductId}|${sizeId}`. */
  lines: Record<string, LastSale>;
}

/** Last sale price of EVERY line at one warehouse, in one request (grid cards). */
export async function getWarehouseLastSales(
  warehouseId: string,
  token: string
): Promise<WarehouseLastSales> {
  const res = await fetch(
    `${API_URL}/api/warehouses/${warehouseId}/last-sales`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    const err = await readError(res);
    throw new Error(err.message || 'Failed to load last sales');
  }
  const body = await readJson<{ data: WarehouseLastSales }>(res);
  return body.data;
}

export interface SoldTotals {
  unitsSold: number;
  netRevenue: number;
  averagePrice: number | null;
}

export async function getWarehouseLinePricing(
  warehouseId: string,
  token: string,
  params: { subProduct: string; size: string }
): Promise<WarehouseLinePricing> {
  const qs = new URLSearchParams(params);
  const res = await fetch(
    `${API_URL}/api/warehouses/${warehouseId}/line-pricing?${qs}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) {
    const err = await readError(res);
    throw new Error(err.message || 'Failed to load warehouse pricing');
  }
  const body = await readJson<{ data: WarehouseLinePricing }>(res);
  return body.data;
}
