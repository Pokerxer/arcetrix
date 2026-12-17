import { describe, expect, it } from 'vitest';
import type { WarehouseStockRow } from '@/services/warehouseStock.service';
import {
  groupProductStock,
  lineValue,
  productStockKpis,
} from './product-stock-helpers';

const row = (over: Partial<WarehouseStockRow> = {}): WarehouseStockRow =>
  ({
    _id: Math.random().toString(36).slice(2),
    warehouse: { _id: 'w1', name: 'Main', code: 'WH-001' },
    subProduct: { _id: 'sp1', costPrice: 100 },
    size: { _id: 's1', size: '70cl', costPrice: 200 },
    currentQuantity: 10,
    reservedQuantity: 0,
    ...over,
  }) as WarehouseStockRow;

describe('line value', () => {
  it('uses the server carrying value, else standard cost × on hand', () => {
    expect(lineValue(row({ stockValue: 1_500 }))).toBe(1_500);
    expect(lineValue(row())).toBe(2_000);
    expect(lineValue(row({ size: { _id: 's1', size: '70cl' } }))).toBe(1_000);
    expect(
      lineValue(row({ subProduct: { _id: 'sp1' }, size: { _id: 's1' } }))
    ).toBeNull();
  });
});

describe('grouping by warehouse', () => {
  const rows = [
    row({
      warehouse: { _id: 'w2', name: 'Depot' },
      currentQuantity: 3,
      reservedQuantity: 5,
    }),
    row({ currentQuantity: 10, reservedQuantity: 2, stockValue: 1_000 }),
    row({ size: { _id: 's2', size: '1L', costPrice: 50 }, currentQuantity: 4 }),
    row({ warehouse: { _id: 'w3', name: 'Main' }, currentQuantity: 1 }),
  ];

  it('keys groups by warehouse id, so same-named warehouses stay apart', () => {
    const { groups } = groupProductStock(rows, '');
    expect(groups.map((g) => g.warehouseId)).toEqual(['w2', 'w1', 'w3']);
  });

  it('sums per-row available (never negative per line) and value', () => {
    const { groups } = groupProductStock(rows, '');
    const depot = groups[0];
    expect(depot.available).toBe(0);
    const main = groups[1];
    expect(main.onHand).toBe(14);
    expect(main.available).toBe(12);
    expect(main.value).toBe(1_000 + 200);
  });

  it('filters by warehouse or size and reports the visible totals', () => {
    const r = groupProductStock(rows, '1l');
    expect(r.groups).toHaveLength(1);
    expect(r.visibleUnits).toBe(4);
    expect(r.totalUnits).toBe(18);
  });
});

describe('page KPIs', () => {
  it('counts only locations that hold stock', () => {
    const k = productStockKpis([
      row({ currentQuantity: 5, reservedQuantity: 7 }),
      row({ warehouse: { _id: 'w2', name: 'Depot' }, currentQuantity: 0 }),
    ]);
    expect(k.stockedLocations).toBe(1);
    expect(k.onHand).toBe(5);
    expect(k.reserved).toBe(7);
    expect(k.available).toBe(0);
    expect(k.value).toBe(1_000);
  });

  it('value is null when no line has a cost basis', () => {
    expect(
      productStockKpis([
        row({ subProduct: { _id: 'sp1' }, size: { _id: 's1' } }),
      ]).value
    ).toBeNull();
  });
});
