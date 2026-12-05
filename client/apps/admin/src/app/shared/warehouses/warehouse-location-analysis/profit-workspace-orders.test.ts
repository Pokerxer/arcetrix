import { describe, expect, it } from 'vitest';
import {
  computeKpis,
  applyMeasure,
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
