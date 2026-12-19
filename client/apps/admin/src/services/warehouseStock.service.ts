// services/warehouseStock.service.ts
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

/**
 * Server-computed warehouse reporting status for one stock line, derived from the
 * tenant's warehouseSettings (low-stock / reorder / overstock / near-expiry
 * thresholds). The server is the source of truth; the client renders these flags.
 */
export interface StockFlags {
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
  outOfStock: boolean;
  lowStock: boolean;
  belowReorder: boolean;
  overstocked: boolean;
  nearExpiry: boolean;
  available: number;
  reorderPoint: number;
  reorderQuantity: number;
  outOfStockAlert: boolean;
  expiryDays: number | null;
}

/**
 * One WarehouseMovement audit row — a stock change on a (warehouse, subProduct,
 * size) line. quantity is signed by convention of `type`; balanceAfter is the
 * line's on-hand count immediately after the movement.
 */
export interface WarehouseMovement {
  _id: string;
  type:
    | 'received'
    | 'adjusted'
    | 'shipped'
    | 'transfer_in'
    | 'transfer_out'
    | 'returned'
    | 'return_out';
  quantity: number;
  balanceAfter: number;
  /** Per-unit buy price captured with the movement (receipts), when known. */
  unitCost?: number | null;
  reference?: string | null;
  transferGroupId?: string | null;
  /** When this movement undoes another (a transfer/vendor return), the
   *  movement it unwinds. */
  parentMovement?: string | null;
  performedBy?: { _id: string; name?: string; email?: string } | null;
  createdAt: string;
}

/** Resolved "last cost price" for a stock line — drives the buy/transfer UIs. */
export interface LastCost {
  unitCost: number | null;
  source: 'movement' | 'batch' | 'standard' | 'none';
  asOf: string | null;
  reference?: string | null;
}

export interface WarehouseStockRow {
  _id: string;
  warehouse:
    | string
    | { _id: string; name?: string; code?: string; type?: string };
  subProduct:
    | string
    | {
        _id: string;
        sku?: string;
        imagesOverride?: { url?: string }[];
        costPrice?: number;
        baseSellingPrice?: number;
        currency?: string;
        /** Tenant's own listing name (tenant-scoped stock reads). */
        tenantLabel?: string;
        tenantLabelProduct?: string | { _id?: string } | null;
        product?: {
          _id: string;
          name?: string;
          /** Catalogue name when the server replaced `name` with the tenant label. */
          platformName?: string;
          slug?: string;
          images?: { url?: string }[];
        };
      };
  size:
    | string
    | {
        _id: string;
        size?: string;
        /** Retail variant identity (DRI-16 additive) — only sizes that carry it. */
        colorName?: string;
        colorHexCode?: string;
        optionName?: string;
        sellingPrice?: number;
        costPrice?: number;
        /** Units in one pack of this size (case/crate); 1 or missing = sold singly. */
        unitsPerPack?: number;
      };
  currentQuantity: number;
  reservedQuantity: number;
  /** Carrying value (batch FIFO/average, standard-cost fallback) from the server. */
  stockValue?: number;
  valuationUnitCost?: number;
  valuationSource?: 'batches' | 'mixed' | 'standard' | 'unpriced';
  zone?: string;
  aisle?: string;
  shelf?: string;
  bin?: string;
  /** Earliest batch expiry across this line's still-stocked lots (ISO), or null. */
  earliestExpiry?: string | null;
  /** This warehouse's cost: open lots' unit cost weighted by units on hand (null = none recorded). */
  warehouseUnitCost?: number | null;
  /** This warehouse's LAST priced arrival (PO receipt, opening stock, transfer in), or null. */
  lastCost?: import('./warehouseLinePricing.service').CostHistoryEntry | null;
  /** Server-computed reporting flags from warehouseSettings thresholds. */
  flags?: StockFlags;
}

/**
 * Flattened stock line returned by GET /api/warehouses/stock/all and consumed by
 * the warehouse-analysis page. One row = one (warehouse, subProduct, size) line,
 * carrying its own cost basis and earliest batch expiry.
 */
export interface StockRow {
  _id: string;
  warehouseId: string;
  warehouseName: string;
  subProductId: string;
  productName: string;
  /** Catalogue name, present only when productName is the tenant's own label. */
  platformName?: string;
  /** Tenant override image, then the central catalogue image. */
  productImage?: string | null;
  /** Central product category (from Product.category), 'Uncategorized' when unset. */
  categoryId?: string | null;
  categoryName?: string;
  sku: string;
  sizeId: string;
  sizeName: string;
  /** Retail variant identity (DRI-16 additive) — only sizes that carry it. */
  colorName?: string | null;
  colorHexCode?: string | null;
  optionName?: string | null;
  currentQuantity: number;
  reservedQuantity: number;
  costPrice: number;
  /** Report carrying value, distinct from the next FIFO issue cost. */
  stockValue?: number;
  valuationUnitCost?: number;
  valuationSource?: 'batches' | 'mixed' | 'standard' | 'unpriced';
  estimatedQuantity?: number;
  unpricedQuantity?: number;
  batchQuantityMismatch?: boolean;
  /** Retail price for the line (size sellingPrice, else subProduct sellingPrice). */
  sellingPrice?: number;
  /** Wholesale price for the size — used when a formula rule has markupBase='wholesale' or a bundle rule has bundleMarkupBase='wholesale'. */
  wholesalePrice?: number;
  /** Units per pack for the size — used when a bundle rule has bundleUnitsMode='pack'. */
  unitsPerPack?: number;
  /** Valuation method used to derive costPrice (fifo | average | standard). */
  valuationMethod?: string;
  minStockLevel: number;
  earliestExpiry: string | null;
  /** Server-computed reporting flags from warehouseSettings thresholds. */
  flags?: StockFlags;
}

export type AdjustType = 'received' | 'shipped' | 'adjusted';

async function handle<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(err.message || fallback);
  }
  return res.json() as Promise<T>;
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const jsonAuth = (token: string) => ({
  'Content-Type': 'application/json',
  ...auth(token),
});

export const warehouseStockService = {
  async getAllStock(
    token: string,
    options: { includeUnstocked?: boolean; purpose?: 'adjustment' } = {}
  ): Promise<{ success: boolean; data: StockRow[] }> {
    const query = new URLSearchParams();
    if (options.includeUnstocked) query.set('includeUnstocked', 'true');
    if (options.purpose) query.set('purpose', options.purpose);
    return handle<{ success: boolean; data: StockRow[] }>(
      await fetch(
        `${API_URL}/api/warehouses/stock/all${query.size ? `?${query}` : ''}`,
        { headers: auth(token) }
      ),
      'Failed to load warehouse stock'
    );
  },
  async getWarehouseStock(warehouseId: string, token: string) {
    return handle<unknown>(
      await fetch(`${API_URL}/api/warehouses/${warehouseId}/stock`, {
        headers: auth(token),
      }),
      'Failed to load warehouse stock'
    );
  },
  async getLastCost(
    subProduct: string,
    size: string,
    token: string
  ): Promise<{ success: boolean; data: LastCost }> {
    const qs = new URLSearchParams({ subProduct, size });
    return handle<{ success: boolean; data: LastCost }>(
      await fetch(`${API_URL}/api/warehouses/last-cost?${qs.toString()}`, {
        headers: auth(token),
      }),
      'Failed to load last cost'
    );
  },
  async getWarehouseMovements(
    warehouseId: string,
    token: string,
    params: { subProduct?: string; size?: string; limit?: number } = {}
  ): Promise<{ success: boolean; data: WarehouseMovement[] }> {
    const qs = new URLSearchParams();
    if (params.subProduct) qs.set('subProduct', params.subProduct);
    if (params.size) qs.set('size', params.size);
    if (params.limit) qs.set('limit', String(params.limit));
    // handle() is untyped upstream; assert the envelope here.
    return handle<{ success: boolean; data: WarehouseMovement[] }>(
      await fetch(
        `${API_URL}/api/warehouses/${warehouseId}/movements${qs.toString() ? `?${qs}` : ''}`,
        { headers: auth(token) }
      ),
      'Failed to load movement history'
    );
  },
  async adjustStock(
    warehouseId: string,
    body: {
      subProduct: string;
      size: string;
      quantity: number;
      type: AdjustType;
      notes?: string;
      /** Per-unit buy price for receipts; persisted on the movement. */
      unitCost?: number | null;
    },
    token: string
  ) {
    return handle(
      await fetch(`${API_URL}/api/warehouses/${warehouseId}/stock/adjust`, {
        method: 'POST',
        headers: jsonAuth(token),
        body: JSON.stringify(body),
      }),
      'Failed to adjust stock'
    );
  },
  async transferStock(
    body: {
      subProduct: string;
      size: string;
      fromWarehouse: string;
      toWarehouse: string;
      quantity: number;
      notes?: string;
    },
    token: string
  ) {
    return handle(
      await fetch(`${API_URL}/api/warehouses/transfer`, {
        method: 'POST',
        headers: jsonAuth(token),
        body: JSON.stringify(body),
      }),
      'Failed to transfer stock'
    );
  },
  async returnMovement(
    movementId: string,
    body: { quantity: number; note?: string },
    token: string
  ) {
    return handle(
      await fetch(`${API_URL}/api/warehouses/movements/${movementId}/return`, {
        method: 'POST',
        headers: jsonAuth(token),
        body: JSON.stringify(body),
      }),
      'Failed to return transfer'
    );
  },
  async getStockByWarehouse(subProductId: string, token: string): Promise<{success: boolean; data: WarehouseStockRow[]}> {
    return handle(
      await fetch(
        `${API_URL}/api/subproducts/${subProductId}/stock-by-warehouse`,
        {
          headers: auth(token),
        }
      ),
      'Failed to load stock breakdown'
    );
  },
};
