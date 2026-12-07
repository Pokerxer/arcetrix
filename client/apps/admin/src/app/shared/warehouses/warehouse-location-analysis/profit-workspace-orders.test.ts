import { describe, expect, it } from 'vitest';
import {
  computeKpis,
  applyMeasure,
  dimensionLabel,
  getItemDimKey,
} from '../../point-of-sale/analysis/measures';
import { toWarehouseAnalysisOrders } from './profit-workspace-orders';

describe('warehouse analysis activity', () => {
  it('groups one receipt and preserves returns on their own day', () => {
    const row = {
      channel: 'transfer' as const,
      documentType: 'transfer' as const,
      documentId: 'tr1',
      reference: 'TRF-1',
      destination: 'Annex',
      product: 'Whisky',
      variant: '70cl',
      sku: 'W1',
      date: '2026-12-03T23:30:00Z',
      quantity: 1,
      revenue: 1200000,
      cost: 1000000,
    };
    const orders = toWarehouseAnalysisOrders(
      [
        { ...row, eventId: 'receipt' },
        {
          ...row,
          eventId: 'receipt',
          product: 'Wine',
          revenue: 200000,
          cost: null,
        },
        {
          ...row,
          eventId: 'return',
          date: '2026-12-05T10:00:00Z',
          quantity: -1,
          revenue: -1200000,
          cost: -1000000,
        },
      ],
      { id: 'warehouse', name: 'Main warehouse' }
    );
    expect(orders).toHaveLength(2);
    expect(orders[0].analysisDay).toBe('2026-12-04');
    expect(orders[1].analysisDay).toBe('2026-12-05');
    const report = computeKpis(orders);
    expect(report.totalRevenue).toBe(2000);
    expect(report.totalProfit).toBe(0);
    expect(report.totalRefunds).toBe(12000);
    expect(report.uncostedLines).toBe(1);
    expect(
      applyMeasure('total_refunds', {
        orders,
        items: orders[1].items || [],
        isItemGroup: true,
      })
    ).toBe(12000);
  });
});

it('keeps the example transfer profit separate from tax', () => {
  const orders = toWarehouseAnalysisOrders(
    [
      {
        channel: 'transfer',
        documentType: 'transfer',
        documentId: 'transfer-sample',
        eventId: 'receipt',
        reference: 'TRF-100',
        product: 'Whisky',
        variant: '70 cl',
        sku: 'WHISKY-70',
        date: '2026-12-06T12:00:00Z',
        validatedFrom: 'unknown',
        quantity: 1,
        revenue: 11500000,
        cost: 10000000,
        tax: 862500,
      },
    ],
    { id: 'source', name: 'Source warehouse' }
  );
  const report = computeKpis(orders);
  expect(report.totalRevenue).toBe(115000);
  expect(report.totalProfit).toBe(15000);
  expect(report.taxCollected).toBe(8625);
  expect(orders[0].analysisDelayMinutes).toBeNull();
});

it('keeps receipt totals at exact cent precision when combining many lines', () => {
  const event = {
    channel: 'sale' as const,
    documentType: 'pos' as const,
    documentId: 'tin',
    eventId: 'receipt',
    reference: 'POS-32',
    product: 'Tonic',
    variant: '',
    sku: 'T',
    date: '2026-12-06T13:00:00Z',
    quantity: 1,
    revenue: 10,
    gross: 12,
    cost: 4,
    tax: 2,
  };
  const [receipt] = toWarehouseAnalysisOrders(
    Array.from({ length: 10 }, () => event),
    { id: 'source' }
  );
  expect(receipt.netSales).toBe(1);
  expect(receipt.taxAmount).toBe(0.2);
  expect(receipt.lineDiscountTotal).toBe(0.2);
});

it('keeps product identity and stored taxonomy available for filtering', () => {
  const [transfer] = toWarehouseAnalysisOrders(
    [
      {
        channel: 'transfer',
        documentType: 'transfer',
        documentId: 'transfer-sample',
        reference: 'TRF-100',
        product: 'Historical label',
        destination: 'Annex',
        destinationId: 'annex-warehouse',
        variant: '',
        sku: '',
        date: '2026-12-06T12:00:00Z',
        quantity: 1,
        revenue: 10,
        cost: 5,
        productId: 'canonical-product',
        subproductId: 'tenant-listing',
        sizeId: 'size-70',
        taxonomy: {
          categoryId: 'wine',
          categoryName: 'Wine',
          subcategoryId: 'red',
          subcategoryName: 'Red',
          brandId: 'mark',
          brandName: 'Maker',
        },
      },
    ],
    { id: 'source' }
  );
  expect(transfer.analysisDestinationId).toBe('annex-warehouse');
  expect(transfer.items?.[0]).toMatchObject({
    productId: 'canonical-product',
    subProductId: 'tenant-listing',
    sizeId: 'size-70',
    categoryId: 'wine',
    category: 'Wine',
    subcategoryId: 'red',
    subcategory: 'Red',
    brandId: 'mark',
    brand: 'Maker',
  });
});

it('groups renamed product variants together while preserving their receipt names', () => {
  const event = {
    channel: 'transfer' as const,
    documentType: 'transfer' as const,
    documentId: 'transfer-id',
    reference: 'TRF-100',
    productId: 'canonical-product',
    sizeId: 'size-70',
    product: 'Original name',
    variant: '70 cl',
    sku: 'BOTTLE-70',
    date: '2026-12-05T12:00:00Z',
    quantity: 1,
    revenue: 1000,
    cost: 500,
  };
  const orders = toWarehouseAnalysisOrders([
    { ...event, product: 'Current name', date: '2026-12-06T12:00:00Z' },
    event,
    { ...event, sizeId: 'size-75', date: '2026-12-06T12:00:00Z' },
  ], { id: 'source' });
  const first = orders[0].items![0];
  const second = orders[1].items![0];
  const otherSize = orders[0].items![1];
  const key = getItemDimKey(second, 'product', {});
  expect(first.name).toBe('Current name');
  expect(second.name).toBe('Original name');
  expect(key).toBe(getItemDimKey(first, 'product', {}));
  expect(key).not.toBe(getItemDimKey(otherSize, 'product', {}));
  expect(dimensionLabel(key)).toBe('Current name · 70 cl');
});
