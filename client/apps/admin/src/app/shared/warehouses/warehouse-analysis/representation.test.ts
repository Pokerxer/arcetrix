// Data-representation regressions for the warehouse stock analysis
// (charts, pivot rows/columns and filters). See
// docs/memory/warehouse-stock-analysis-representation.md.
import { describe, expect, it } from 'vitest';
import type { StockRow } from '@/services/warehouseStock.service';
import {
  applyFilters,
  computeGroupData,
  computeHierarchicalPivot,
  computeKpis,
  computeMultiSeries,
  fmtAxisVal,
  fmtCompact,
  fmtDataLabel,
  fmtShort,
  limitSeries,
  rowStockValue,
} from '../warehouse-analysis-helpers';

let seq = 0;
const row = (over: Partial<StockRow> = {}): StockRow =>
  ({
    _id: `r${++seq}`,
    warehouseId: 'wh1',
    warehouseName: 'Main Shop',
    subProductId: 'sp1',
    productName: 'Jack Daniels',
    sku: 'JD-70',
    sizeId: 'sz1',
    sizeName: '70cl',
    currentQuantity: 10,
    reservedQuantity: 0,
    costPrice: 1000,
    minStockLevel: 4,
    earliestExpiry: null,
    ...over,
  }) as StockRow;
const identity = (v: number) => v;

describe('compact number formatting', () => {
  it('uses B for billions and trims to three significant digits', () => {
    expect(fmtShort(1_219_978_141)).toBe('1.22B');
    expect(fmtShort(821_800_000)).toBe('822M');
    expect(fmtShort(93_089_944)).toBe('93.1M');
    expect(fmtShort(1_500)).toBe('1.5K');
    expect(fmtShort(2_000)).toBe('2K');
    expect(fmtShort(999_999)).toBe('1M');
    expect(fmtShort(250)).toBe('250');
    expect(fmtShort(0)).toBe('0');
    expect(fmtShort(-2_500_000)).toBe('-2.5M');
    expect(fmtShort(Number.NaN)).toBe('0');
  });

  it('axis ticks never round 1,500 to 2K or show 1400.0M', () => {
    expect(fmtAxisVal(1_500, 'on_hand_qty')).toBe('1.5K');
    expect(fmtAxisVal(1_500, 'stock_value')).toBe('₦1.5K');
    expect(fmtAxisVal(1_400_000_000, 'stock_value')).toBe('₦1.4B');
    expect(fmtAxisVal(350_000_000, 'stock_value')).toBe('₦350M');
  });

  it('bar labels and compact KPIs use the same scale', () => {
    expect(fmtDataLabel(1_219_978_141, 'stock_value')).toBe('₦1.22B');
    expect(fmtDataLabel(1_500, 'on_hand_qty')).toBe('1.5K');
    expect(fmtCompact(2_465_446_139)).toBe('₦2.47B');
  });
});

describe('stock value uses the server carrying value', () => {
  it('prefers stockValue and falls back to quantity × cost', () => {
    expect(rowStockValue(row({ stockValue: 7_500 }))).toBe(7_500);
    expect(rowStockValue(row({ stockValue: undefined }))).toBe(10_000);
  });

  it('charts, pivot and KPIs agree on the carrying value', () => {
    const rows = [row({ stockValue: 7_500 }), row({ _id: 'x', subProductId: 'sp2', stockValue: 2_500 })];
    expect(computeKpis(rows, identity).value).toBe(10_000);
    expect(computeGroupData(rows, 'warehouse', 'stock_value', {}, identity, [])[0].value).toBe(10_000);
    const pivot = computeHierarchicalPivot(rows, ['product'], [], 'stock_value', {}, identity)!;
    expect(pivot.grandTotal).toBe(10_000);
  });
});

describe('dimension identity', () => {
  it('keeps same-named warehouses and products apart and labels them distinctly', () => {
    const rows = [
      row({ warehouseId: 'w1', warehouseName: 'Wyn City', subProductId: 'p1', sku: 'A-1' }),
      row({ warehouseId: 'w2', warehouseName: 'Wyn City', subProductId: 'p2', sku: 'B-2' }),
    ];
    const byWarehouse = computeGroupData(rows, 'warehouse', 'on_hand_qty', {}, identity, []);
    expect(byWarehouse).toHaveLength(2);
    expect(new Set(byWarehouse.map((g) => g.label)).size).toBe(2);
    const byProduct = computeGroupData(rows, 'product', 'on_hand_qty', {}, identity, []);
    expect(byProduct.map((g) => g.label).sort()).toEqual(['Jack Daniels · A-1', 'Jack Daniels · B-2']);
  });

  it('labels unique names plainly', () => {
    const out = computeGroupData([row()], 'product', 'on_hand_qty', {}, identity, []);
    expect(out[0].label).toBe('Jack Daniels');
    expect(out[0].isoKey).toBe('sp1');
  });
});

describe('ordered dimensions', () => {
  const now = Date.now();
  const days = (n: number) => new Date(now + n * 86_400_000).toISOString();
  const rows = [
    row({ currentQuantity: 100, earliestExpiry: null }),
    row({ currentQuantity: 1, earliestExpiry: days(-2) }),
    row({ currentQuantity: 5, earliestExpiry: days(10) }),
    row({ currentQuantity: 0 }),
    row({ currentQuantity: 3, minStockLevel: 4 }),
  ];

  it('expiry and stock status keep their natural order by default', () => {
    expect(computeGroupData(rows, 'expiry', 'on_hand_qty', {}, identity, []).map((g) => g.label)).toEqual([
      'Expired',
      '≤ 30 days',
      'No Expiry',
    ]);
    expect(
      computeGroupData(rows, 'stock_status', 'on_hand_qty', {}, identity, []).map((g) => g.label),
    ).toEqual(['In Stock', 'Low Stock', 'Out of Stock']);
  });

  it('an explicit sort still wins', () => {
    expect(
      computeGroupData(rows, 'expiry', 'on_hand_qty', {}, identity, [{ field: 'value', dir: 'desc' }])[0]
        .label,
    ).toBe('No Expiry');
  });

  it('series and pivot columns follow the same natural order', () => {
    const multi = computeMultiSeries(rows, 'warehouse', 'stock_status', 'on_hand_qty', {}, identity, []);
    expect(multi.series.map((s) => multi.seriesLabels[s])).toEqual(['In Stock', 'Low Stock', 'Out of Stock']);
    const pivot = computeHierarchicalPivot(rows, ['warehouse'], ['expiry'], 'on_hand_qty', {}, identity)!;
    expect(pivot.colVals0.map((k) => pivot.keyLabels[k])).toEqual(['Expired', '≤ 30 days', 'No Expiry']);
  });
});

describe('stock state filters match the Stock Status grouping', () => {
  it('In Stock excludes low and out lines', () => {
    const rows = [
      row({ _id: 'in', currentQuantity: 10 }),
      row({ _id: 'low', currentQuantity: 2 }),
      row({ _id: 'out', currentQuantity: 0 }),
    ];
    expect(applyFilters(rows, ['in_stock'], {}).map((r) => r._id)).toEqual(['in']);
    expect(applyFilters(rows, ['in_stock', 'low_stock'], {}).map((r) => r._id)).toEqual(['in', 'low']);
  });
});

describe('pivot hierarchy', () => {
  const rows = [
    row({ warehouseId: 'w1', warehouseName: 'A', subProductId: 'p1', sizeId: 's1', sizeName: '70cl', currentQuantity: 2 }),
    row({ warehouseId: 'w1', warehouseName: 'A', subProductId: 'p1', sizeId: 's2', sizeName: '1L', currentQuantity: 3 }),
    row({ warehouseId: 'w2', warehouseName: 'B', subProductId: 'p1', sizeId: 's1', sizeName: '70cl', currentQuantity: 7 }),
  ];

  it('exposes children at every row depth, including a third level', () => {
    const p = computeHierarchicalPivot(rows, ['warehouse', 'product', 'size'], [], 'on_hand_qty', {}, identity)!;
    expect(p.rowChildren(['w1'])).toEqual(['p1']);
    expect(p.rowChildren(['w1', 'p1'])).toEqual(['s2', 's1']);
    expect(p.getValue(['w1', 'p1', 's2'], [])).toBe(3);
    expect(p.rowChildren(['w1', 'p1', 's2'])).toEqual([]);
  });

  it('exposes column children and values along both axes', () => {
    const p = computeHierarchicalPivot(rows, ['product'], ['warehouse', 'size'], 'on_hand_qty', {}, identity)!;
    expect(p.colVals0).toEqual(['w2', 'w1']);
    expect(p.colChildren(['w1'])).toEqual(['s2', 's1']);
    expect(p.getValue(['p1'], ['w1', 's1'])).toBe(2);
  });
});

describe('series capping for charts', () => {
  it('keeps the largest series and folds the rest into one Others series', () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      row({ subProductId: `p${i}`, productName: `P${i}`, currentQuantity: i + 1 }),
    );
    const multi = computeMultiSeries(rows, 'warehouse', 'product', 'on_hand_qty', {}, identity, []);
    const capped = limitSeries(multi, 8);
    expect(capped.series).toHaveLength(8);
    expect(capped.series[7]).toBe('__others__');
    expect(capped.seriesLabels.__others__).toBe('5 others');
    expect(capped.rows[0].__others__).toBe(1 + 2 + 3 + 4 + 5);
    expect(capped.rows[0].__total__).toBe(multi.rows[0].__total__);
    expect(capped.orderMap[capped.rows[0].isoKey].__others__).toHaveLength(5);
  });

  it('leaves short series untouched', () => {
    const multi = computeMultiSeries([row()], 'warehouse', 'product', 'on_hand_qty', {}, identity, []);
    expect(limitSeries(multi, 8)).toBe(multi);
  });
});

describe('pivot follows the Sort menu', () => {
  const rows = [
    row({ warehouseId: 'w1', warehouseName: 'Beta', subProductId: 'p1', productName: 'Zinfandel', currentQuantity: 9 }),
    row({ warehouseId: 'w1', warehouseName: 'Beta', subProductId: 'p2', productName: 'Amarone', currentQuantity: 1 }),
    row({ warehouseId: 'w2', warehouseName: 'Alpha', subProductId: 'p1', productName: 'Zinfandel', currentQuantity: 2 }),
    row({ warehouseId: 'w2', warehouseName: 'Alpha', subProductId: 'p3', productName: 'Merlot', currentQuantity: 1 }),
    row({ warehouseId: 'w2', warehouseName: 'Alpha', subProductId: 'p4', productName: 'Barolo', currentQuantity: 1 }),
  ];
  const labels = (p: NonNullable<ReturnType<typeof computeHierarchicalPivot>>, keys: string[]) =>
    keys.map((k) => p.keyLabels[k]);

  it('sorts rows by label at every level', () => {
    const p = computeHierarchicalPivot(rows, ['warehouse', 'product'], [], 'on_hand_qty', {}, identity, [
      { field: 'label', dir: 'asc' },
    ])!;
    expect(labels(p, p.rowVals0)).toEqual(['Alpha', 'Beta']);
    expect(labels(p, p.rowChildren(['w1']))).toEqual(['Amarone', 'Zinfandel']);
  });

  it('sorts rows by value ascending and by line count', () => {
    const asc = computeHierarchicalPivot(rows, ['warehouse'], [], 'on_hand_qty', {}, identity, [
      { field: 'value', dir: 'asc' },
    ])!;
    expect(labels(asc, asc.rowVals0)).toEqual(['Alpha', 'Beta']); // 4 < 10
    const byLines = computeHierarchicalPivot(rows, ['warehouse'], [], 'on_hand_qty', {}, identity, [
      { field: 'lines', dir: 'desc' },
    ])!;
    expect(labels(byLines, byLines.rowVals0)).toEqual(['Alpha', 'Beta']); // 3 lines > 2
  });

  it('keeps the default order with no sort, and columns are unaffected', () => {
    const p = computeHierarchicalPivot(rows, ['warehouse'], ['product'], 'on_hand_qty', {}, identity, [
      { field: 'label', dir: 'asc' },
    ])!;
    expect(labels(p, p.colVals0)[0]).toBe('Zinfandel'); // largest column first
    const d = computeHierarchicalPivot(rows, ['warehouse'], [], 'on_hand_qty', {}, identity)!;
    expect(labels(d, d.rowVals0)).toEqual(['Beta', 'Alpha']);
  });
});
