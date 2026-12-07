import { describe, expect, it } from 'vitest';
import type { ReportOrder, ReportOrderItem } from '../report-totals';
import { applyMeasure, computeKpis, dimensionLabel, getItemDimKey, getOrderDimKey } from './measures';
import { combineWarehouseScopes, filterWarehouseLines, restoreSavedSearch, scopeWarehouseOrderItems, validAnalysisDateRange } from './warehouse-scope';

const whisky: ReportOrderItem = { name: 'Whisky', sku: 'MALT-001', categoryId: 'spirits', subcategoryId: 'malt', brandId: 'one', quantity: 1, priceAtPurchase: 115000, itemSubtotal: 115000, reportCost: 100000, taxAmount: 8625 };
const wine: ReportOrderItem = { name: 'Wine', categoryId: 'wines', brandId: 'two', quantity: 1, priceAtPurchase: 50000, itemSubtotal: 50000, reportCost: null, taxAmount: 0 };
const order: ReportOrder = { _id: 'transfer', orderNumber: 'TR-123', analysisSource: 'Warehouse transfers', analysisDestination: 'Garki', total: 165000, paymentMethod: 'internal_transfer', placedAt: '2026-12-01', createdAt: '2026-12-01', items: [whisky, wine] };

describe('warehouse analytics scope', () => {
  it('intersects product constraints on the same line and never restores excluded items', () => {
    expect(filterWarehouseLines([order], ['category_spirits', 'brand_two'], '', {})).toEqual([]);
    expect(filterWarehouseLines([order], ['product_search:malt-001', 'category_wines'], '', {})).toEqual([]);
    const result = filterWarehouseLines([order], ['category_malt'], '', {});
    expect(result[0]?.items).toEqual([whisky]);
    expect(result[0]?.taxAmount).toBe(8625);
    expect(result[0]?.total).toBe(115000);
  });

  it('finds a reference or destination without bypassing selected product constraints', () => {
    expect(filterWarehouseLines([order], ['brand_one'], 'tr-123', {})[0]?.items).toEqual([whisky]);
    expect(filterWarehouseLines([order], ['product_search:wine'], 'garki', {})[0]?.items).toEqual([wine]);
    expect(filterWarehouseLines([order], ['brand_two'], 'malt-001', {})).toEqual([]);
  });

  it('prefers recorded line taxonomy over the current catalog lookup', () => {
    const items = [{ ...whisky, name: 'Historical label', subProductId: 'sub-1' }];
    const catalog = { 'sub-1': { catId: 'fashion', catName: 'Fashion', brandId: 'two' } };
    expect(filterWarehouseLines([{ ...order, items }], ['category_spirits'], '', catalog)).toHaveLength(1);
    expect(filterWarehouseLines([{ ...order, items }], ['category_fashion'], '', catalog)).toEqual([]);
  });

  it('does not assign taxonomy from a same-name product when a report ID is known', () => {
    const item = { ...wine, categoryId: undefined, subProductId: 'archived' };
    const catalog = { Wine: { catId: 'spirits', catName: 'Spirits' } };
    expect(filterWarehouseLines([{ ...order, items: [item] }], ['category_spirits'], '', catalog)).toEqual([]);
  });

  it('distinguishes same-name products, sizes and destinations while retaining labels', () => {
    const productA = getItemDimKey({ ...wine, productId: 'wine-a', sizeId: '375' }, 'product', {});
    const productB = getItemDimKey({ ...wine, productId: 'wine-b', sizeId: '375' }, 'product', {});
    const larger = getItemDimKey({ ...wine, productId: 'wine-a', sizeId: '750' }, 'product', {});
    expect(new Set([productA, productB, larger]).size).toBe(3);
    expect([productA, productB, larger].map(dimensionLabel)).toEqual(['Wine', 'Wine', 'Wine']);
    const a = getOrderDimKey({ ...order, analysisDestinationId: 'a' }, 'report_destination');
    const b = getOrderDimKey({ ...order, analysisDestinationId: 'b' }, 'report_destination');
    expect(a).not.toBe(b);
    expect(dimensionLabel(a)).toBe('Garki');
  });

  it('combines group drill slices without counting the same receipt or line twice', () => {
    const first = scopeWarehouseOrderItems(order, [whisky]);
    const second = scopeWarehouseOrderItems(order, [wine]);
    const merged = combineWarehouseScopes([first, second, first]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ total: 165000, taxAmount: 8625, items: [whisky, wine] });
  });

  it('uses costed revenue for margin in both headline and grouped measures', () => {
    const expected = 15000 / 115000 * 100;
    expect(computeKpis([order]).marginPct).toBeCloseTo(expected);
    expect(applyMeasure('margin', { orders: [order], items: [whisky, wine], isItemGroup: true })).toBeCloseTo(expected);
  });

  it('restores both custom dates and all three grouping levels, without reusing a previous date', () => {
    expect(restoreSavedSearch({
      filters: ['date_custom', 'brand_one'], groupBy: 'report_source', groupBy2: 'product', groupBy3: 'order_day',
      dateStart: '2026-12-01', dateEnd: '2026-12-03',
    })).toEqual({
      filters: ['date_custom', 'brand_one'],
      groups: ['report_source', 'product', 'order_day'],
      dateStart: '2026-12-01',
      dateEnd: '2026-12-03',
    });
    expect(restoreSavedSearch({ filters: ['date_custom'] })).toEqual({ filters: [], groups: [], dateStart: '', dateEnd: '' });
    expect(validAnalysisDateRange('2026-02-30', '2026-03-04')).toBe(false);
    expect(validAnalysisDateRange('2028-02-29', '2028-03-04')).toBe(true);
  });
});
