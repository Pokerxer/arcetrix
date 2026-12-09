import { readWarehouseData } from './warehouseHistory.service';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

/** A supported currency code (lib/currency); defaults to the tenant's. */
export type ProfitCurrency = string;

export interface WarehouseProfitScope {
  start: string;
  end: string;
  currency: ProfitCurrency;
}

export interface WarehouseProfitEvent {
  channel: 'sale' | 'transfer';
  documentType: 'pos' | 'salesOrder' | 'transfer';
  documentId: string;
  reference: string;
  destination?: string;
  destinationId?: string;
  product: string;
  productId?: string;
  subproductId?: string;
  sizeId?: string;
  taxonomy?: {
    categoryId?: string;
    categoryName?: string;
    subcategoryId?: string;
    subcategoryName?: string;
    brandId?: string;
    brandName?: string;
  };
  variant: string;
  sku: string;
  date: string;
  quantity: number;
  revenue: number;
  cost: number | null;
  costEstimated?: boolean;
  eventId?: string;
  invoiced?: boolean;
  gross?: number;
  returnedValue?: number;
  tax?: number;
  tips?: number;
  cashRefund?: number;
  staff?: { firstName: string; lastName: string; posName?: string };
  terminal?: string;
  openedAt?: string;
  validatedFrom?: string;
  customer?: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    customerId?: string;
  };
  paymentMethod?: string;
  splitPayments?: { method: string; amount: number }[];
}

export async function getWarehouseProfitEvents(
  warehouseId: string,
  token: string,
  scope: WarehouseProfitScope,
  signal?: AbortSignal
): Promise<{ events: WarehouseProfitEvent[] }> {
  const params = new URLSearchParams({ ...scope, view: 'workspace' });
  const data = await readWarehouseData<{
    events: (WarehouseProfitEvent & { currency: ProfitCurrency })[];
  }>(
    `${API_URL}/api/warehouses/${encodeURIComponent(warehouseId)}/profit-analysis?${params}`,
    token,
    signal
  );
  if (
    !Array.isArray(data?.events) ||
    !data.events.every(
      (event) =>
        event?.currency === scope.currency &&
        Number.isFinite(Date.parse(event.date)) &&
        Number.isFinite(event.quantity) &&
        [
          event.revenue,
          event.cost,
          event.gross,
          event.returnedValue,
          event.tax,
          event.tips,
          event.cashRefund,
        ].every((amount) => amount == null || Number.isSafeInteger(amount)) &&
        Number.isSafeInteger(event.revenue) &&
        (event.cost === null || Number.isSafeInteger(event.cost))
    )
  ) {
    throw new Error('The warehouse report returned invalid activity.');
  }
  return data;
}
