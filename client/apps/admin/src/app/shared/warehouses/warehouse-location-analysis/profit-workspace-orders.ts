import { routes } from '@/config/routes';
import type { WarehouseProfitEvent } from '@/services/warehouseProfit.service';
import { warehouseProductIdentity } from '../../point-of-sale/analysis/warehouse-scope';
import type { ReportOrder } from '../../point-of-sale/report-totals';

const lagosDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' });
const lagosHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Lagos',
  hour: '2-digit',
  hourCycle: 'h23',
});

function addMinor(total: number, amount: number): number {
  return (Math.round(total * 100) + amount) / 100;
}

function documentUrl(event: WarehouseProfitEvent) {
  if (event.documentType === 'transfer')
    return routes.eCommerce.stockTransferDetails(event.documentId);
  if (event.documentType === 'salesOrder')
    return routes.eCommerce.salesDetails(event.documentId);
  return routes.eCommerce.orderDetails(event.documentId);
}

function productLabels(events: WarehouseProfitEvent[]) {
  const labels = new Map<string, { date: number; label: string }>();
  for (const row of events) {
    const key = warehouseProductIdentity({ ...row, subProductId: row.subproductId });
    if (!key) continue;
    const date = Date.parse(row.date);
    if (date < (labels.get(key)?.date ?? -Infinity)) continue;
    labels.set(key, { date, label: [row.product, row.variant].filter(Boolean).join(' · ') });
  }
  return labels;
}

export function toWarehouseAnalysisOrders(
  events: WarehouseProfitEvent[],
  warehouse: { id: string; name?: string }
): ReportOrder[] {
  const orders = new Map<string, ReportOrder>();
  const labels = productLabels(events);
  for (const row of events) {
    const returned =
      row.returnedValue !== undefined || row.quantity < 0 || row.revenue < 0;
    const id = JSON.stringify([
      row.documentType,
      row.documentId,
      row.eventId || row.date,
      returned,
    ]);
    const date = new Date(row.date);
    const validatedFrom = row.validatedFrom
      ? Date.parse(row.validatedFrom)
      : NaN;
    if (!orders.has(id))
      orders.set(id, {
        _id: id,
        orderNumber: row.reference,
        placedAt: row.date,
        createdAt: row.date,
        analysisDay: lagosDay.format(date),
        analysisHour: Number(lagosHour.format(date)),
        analysisReturn: returned,
        analysisInvoice: row.invoiced ?? row.documentType === 'pos',
        analysisDelayMinutes:
          !returned && Number.isFinite(validatedFrom)
            ? Math.max(0, (date.getTime() - validatedFrom) / 60000)
            : null,
        analysisSource:
          row.channel === 'transfer' ? 'Warehouse transfers' : 'Customer sales',
        analysisDestination:
          row.destination ||
          (row.channel === 'sale'
            ? 'Customer sales'
            : 'Destination unavailable'),
        analysisDestinationId: row.destinationId || undefined,
        analysisUrl: documentUrl(row),
        total: 0,
        netSales: 0,
        grossRevenue: 0,
        returnDeduction: 0,
        totalRefunds: 0,
        totalTips: 0,
        lineDiscountTotal: 0,
        taxAmount: 0,
        paymentMethod:
          row.channel === 'transfer'
            ? 'internal_transfer'
            : row.paymentMethod || 'other',
        paymentStatus: returned
          ? 'refunded'
          : row.documentType === 'pos'
            ? 'paid'
            : undefined,
        status: 'completed',
        posStaff: row.staff,
        customer: row.customer,
        session:
          row.terminal || row.openedAt
            ? { _id: id, terminalType: row.terminal, openedAt: row.openedAt }
            : null,
        paymentDetails: { splitPayments: row.splitPayments },
        items: [],
        refunds: returned ? [{ refundedAt: row.date, totalRefunded: 0 }] : [],
      });
    const order = orders.get(id)!;
    const revenue = row.revenue / 100;
    const grossMinor = returned ? 0 : (row.gross ?? row.revenue);
    const returnedMinor = returned
      ? (row.returnedValue ?? Math.max(0, -row.revenue))
      : 0;
    const discountMinor = returned ? 0 : Math.max(0, grossMinor - row.revenue);
    const productIdentity = warehouseProductIdentity({ ...row, subProductId: row.subproductId });
    order.items!.push({
      name: row.product,
      productId: row.productId || undefined,
      analysisProductLabel: productIdentity ? labels.get(productIdentity)?.label : undefined,
      subProductId: row.subproductId || undefined,
      sizeId: row.sizeId || undefined,
      categoryId: row.taxonomy?.categoryId,
      category: row.taxonomy?.categoryName,
      subcategoryId: row.taxonomy?.subcategoryId,
      subcategory: row.taxonomy?.subcategoryName,
      brandId: row.taxonomy?.brandId,
      brand: row.taxonomy?.brandName,
      sku: row.sku,
      variant: row.variant,
      quantity: row.quantity,
      netQuantity: row.quantity,
      netSales: revenue,
      priceAtPurchase: row.quantity ? revenue / row.quantity : 0,
      itemSubtotal: revenue,
      grossSubtotal: grossMinor / 100,
      reportCost: row.cost === null ? null : row.cost / 100,
      reportCostEstimated: row.costEstimated,
      reportReturnValue: returnedMinor / 100,
      reportTips: (row.tips || 0) / 100,
      reportCashRefund: (row.cashRefund || 0) / 100,
      discountAmount: discountMinor / 100,
      taxAmount: (row.tax || 0) / 100,
      warehouse: { _id: warehouse.id, name: warehouse.name },
    });
    order.total = addMinor(order.total, row.revenue);
    order.netSales = order.total;
    order.grossRevenue = addMinor(order.grossRevenue ?? 0, grossMinor);
    order.returnDeduction = addMinor(order.returnDeduction ?? 0, returnedMinor);
    order.totalRefunds = addMinor(order.totalRefunds ?? 0, row.cashRefund ?? 0);
    order.totalTips = addMinor(order.totalTips ?? 0, row.tips ?? 0);
    order.taxAmount = addMinor(order.taxAmount ?? 0, row.tax ?? 0);
    order.lineDiscountTotal = addMinor(
      order.lineDiscountTotal ?? 0,
      discountMinor
    );
    if (returned && order.refunds?.[0]) {
      order.refunds[0].totalRefunded = order.totalRefunds;
    }
  }
  return [...orders.values()];
}
