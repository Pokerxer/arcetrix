import { lineNetSales, type ReportOrder, type ReportOrderItem } from '../report-totals';
import type { DimItem, DimProdMeta, GroupByKey } from './measures';

export function warehouseProductIdentity(item: DimItem): string | undefined {
  const product = item.productId || item.subProductId;
  return product ? JSON.stringify([product, item.sizeId || item.variant || '']) : undefined;
}

export function analysisProductMeta(item: DimItem & { name: string }, catalog: Record<string, DimProdMeta>): DimProdMeta {
  const current = item.subProductId
    ? catalog[item.subProductId]
    : item.productId ? undefined : catalog[item.name];
  return {
    catId: item.categoryId ?? current?.catId,
    catName: item.category || current?.catName,
    subCatId: item.subcategoryId ?? current?.subCatId,
    subCatName: item.subcategory || current?.subCatName,
    brandId: item.brandId ?? current?.brandId,
    brandName: item.brand || current?.brandName,
  };
}

export function scopeWarehouseOrderItems(order: ReportOrder, items: ReportOrderItem[]): ReportOrder {
  if (!order.analysisSource || items.length === order.items?.length) return order;
  const sum = (read: (item: ReportOrderItem) => number | undefined) =>
    items.reduce((total, item) => total + Math.round((read(item) ?? 0) * 100), 0) / 100;
  const total = sum(lineNetSales);
  const totalRefunds = sum(item => item.reportCashRefund);
  return {
    ...order,
    items,
    total,
    netSales: total,
    grossRevenue: sum(item => item.grossSubtotal),
    returnDeduction: sum(item => item.reportReturnValue),
    totalTips: sum(item => item.reportTips),
    totalRefunds,
    taxAmount: sum(item => item.taxAmount),
    lineDiscountTotal: sum(item => item.discountAmount),
    refunds: order.refunds?.map((refund, index) => ({
      ...refund, totalRefunded: index === 0 ? totalRefunds : 0,
    })),
  };
}

export function combineWarehouseScopes(orders: ReportOrder[]): ReportOrder[] {
  const grouped = new Map<string, { order: ReportOrder; items: Set<ReportOrderItem> }>();
  for (const order of orders) {
    const group = grouped.get(order._id) ?? { order, items: new Set<ReportOrderItem>() };
    order.items?.forEach(item => group.items.add(item));
    grouped.set(order._id, group);
  }
  return Array.from(grouped.values(), group => scopeWarehouseOrderItems(group.order, [...group.items]));
}

const includes = (query: string, fields: (string | undefined)[]) =>
  fields.some(value => value?.toLowerCase().includes(query));

export function filterWarehouseLines(
  orders: ReportOrder[],
  filters: string[],
  liveQuery: string,
  catalog: Record<string, DimProdMeta>
): ReportOrder[] {
  const values = (prefix: string) => filters.filter(key => key.startsWith(prefix))
    .map(key => key.slice(prefix.length).toLowerCase());
  const categories = values('category_');
  const brands = values('brand_');
  const products = values('product_search:');
  const categoryNames = values('catname_search:');
  const query = liveQuery.trim().toLowerCase();
  if (!categories.length && !brands.length && !products.length && !categoryNames.length && !query) return orders;

  return orders.flatMap(order => {
    const receiptMatches = query && includes(query, [
      order.orderNumber, order.receiptNumber, order.analysisDestination,
      order.posStaff?.posName,
      `${order.posStaff?.firstName ?? ''} ${order.posStaff?.lastName ?? ''}`.trim(),
      `${order.customer?.firstName ?? ''} ${order.customer?.lastName ?? ''}`.trim(),
      order.customer?.phone,
    ]);
    const items = (order.items ?? []).filter(item => {
      const meta = analysisProductMeta(item, catalog);
      const identity = [item.name, item.variant, item.sku];
      return (!categories.length || [meta.catId, meta.subCatId].some(id => id && categories.includes(id.toLowerCase()))) &&
        (!brands.length || (meta.brandId && brands.includes(meta.brandId.toLowerCase()))) &&
        (!products.length || products.some(product => includes(product, identity))) &&
        (!categoryNames.length || categoryNames.some(name => includes(name, [meta.catName, meta.subCatName]))) &&
        (!query || receiptMatches || includes(query, [...identity, meta.catName, meta.subCatName, meta.brandName]));
    });
    return items.length ? [scopeWarehouseOrderItems(order, items)] : [];
  });
}

export const isWarehouseLineFilter = (key: string) =>
  ['category_', 'brand_', 'product_search:', 'catname_search:'].some(prefix => key.startsWith(prefix));

const lagosDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' });

export function lagosAnalysisDate(now: Date) {
  return new Date(`${lagosDate.format(now)}T12:00:00`);
}

export function validAnalysisDateRange(start?: string, end?: string) {
  const validDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  return !!start && !!end && validDate(start) && validDate(end) && start <= end;
}

export function restoreSavedSearch(search: {
  filters: string[];
  groupBy?: GroupByKey | null;
  groupBy2?: GroupByKey | null;
  groupBy3?: GroupByKey | null;
  dateStart?: string;
  dateEnd?: string;
}) {
  const validRange = search.filters.includes('date_custom') && validAnalysisDateRange(search.dateStart, search.dateEnd);
  return {
    filters: validRange ? search.filters : search.filters.filter(filter => filter !== 'date_custom'),
    groups: [search.groupBy, search.groupBy2, search.groupBy3].filter((group): group is GroupByKey => !!group),
    dateStart: validRange ? search.dateStart! : '',
    dateEnd: validRange ? search.dateEnd! : '',
  };
}
