// @vitest-environment jsdom
import { useState } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StockRow } from '@/services/warehouseStock.service';
import {
  computeHierarchicalPivot,
  type GroupByKey,
} from '../warehouse-analysis-helpers';
import { PivotView } from '../warehouse-analysis-pivot';
import {
  allExpandableRowIds,
  buildPivotLayout,
  pathId,
  pivotExportGrid,
} from './pivot-layout';

afterEach(cleanup);

let seq = 0;
const row = (over: Partial<StockRow>): StockRow =>
  ({
    _id: `r${++seq}`,
    warehouseId: 'w1',
    warehouseName: 'Main',
    subProductId: 'p1',
    productName: 'Gin',
    sku: 'G-1',
    sizeId: 's1',
    sizeName: '70cl',
    currentQuantity: 1,
    reservedQuantity: 0,
    costPrice: 100,
    minStockLevel: 0,
    earliestExpiry: null,
    ...over,
  }) as StockRow;
const rows = [
  row({
    warehouseId: 'w1',
    warehouseName: 'Main',
    sizeId: 's1',
    sizeName: '70cl',
    currentQuantity: 2,
  }),
  row({
    warehouseId: 'w1',
    warehouseName: 'Main',
    sizeId: 's2',
    sizeName: '1L',
    currentQuantity: 3,
  }),
  row({
    warehouseId: 'w2',
    warehouseName: 'Depot',
    sizeId: 's1',
    sizeName: '70cl',
    currentQuantity: 7,
  }),
];
const pivot = (r: GroupByKey[], c: GroupByKey[]) =>
  computeHierarchicalPivot(rows, r, c, 'on_hand_qty', {}, (v) => v)!;

describe('pivot layout', () => {
  it('nests rows to the third level and puts the grand Total column last', () => {
    const p = pivot(['warehouse', 'product', 'size'], []);
    const layout = buildPivotLayout(
      p,
      ['warehouse', 'product', 'size'],
      [],
      new Set([pathId(['w1']), pathId(['w1', 'p1'])]),
      new Set()
    );
    expect(layout.rows.map((r) => [r.depth, r.label])).toEqual([
      [0, 'Depot'],
      [0, 'Main'],
      [1, 'Gin'],
      [2, '1L'],
      [2, '70cl'],
    ]);
    expect(layout.rows.at(-1)!.expandable).toBe(false);
    expect(layout.leaves.map((c) => c.label)).toEqual(['Total']);
  });

  it('an expanded column shows its children and its own subtotal', () => {
    const p = pivot(['product'], ['warehouse', 'size']);
    const layout = buildPivotLayout(
      p,
      ['product'],
      ['warehouse', 'size'],
      new Set(),
      new Set([pathId(['w1'])])
    );
    expect(layout.leaves.map((c) => c.label)).toEqual([
      'Depot',
      'Main › 1L',
      'Main › 70cl',
      'Main total',
      'Total',
    ]);
    expect(layout.header).toHaveLength(2);
    expect(
      layout.header[0].map((h) => [h.label, h.colSpan, h.rowSpan])
    ).toEqual([
      ['Depot', 1, 2],
      ['Main', 3, 1],
      ['Total', 1, 2],
    ]);
    const grid = pivotExportGrid(p, ['product'], layout);
    expect(grid.body[0].values).toEqual([7, 3, 2, 5, 12]);
    expect(grid.body.at(-1)).toEqual({
      label: 'Total',
      values: [7, 3, 2, 5, 12],
      bold: true,
    });
  });

  it('expand all reaches every level', () => {
    const p = pivot(['warehouse', 'product', 'size'], []);
    expect(allExpandableRowIds(p, ['warehouse', 'product', 'size'])).toEqual(
      new Set([
        pathId(['w2']),
        pathId(['w2', 'p1']),
        pathId(['w1']),
        pathId(['w1', 'p1']),
      ])
    );
  });
});

function Harness({
  rowDims,
  colDims,
}: {
  rowDims: GroupByKey[];
  colDims: GroupByKey[];
}) {
  const [r, setR] = useState(rowDims);
  const [c, setC] = useState(colDims);
  const [er, setEr] = useState(new Set<string>());
  const [ec, setEc] = useState(new Set<string>());
  const [heat, setHeat] = useState(false);
  const [lines, setLines] = useState(false);
  const [search, setSearch] = useState('');
  return (
    <PivotView
      pivotData={computeHierarchicalPivot(
        rows,
        r,
        c,
        'on_hand_qty',
        {},
        (v) => v
      )}
      pivotRowDims={r}
      pivotColDims={c}
      measure="on_hand_qty"
      pivotHeatMap={heat}
      pivotShowOrders={lines}
      pivotRowSearch={search}
      expandedRows={er}
      expandedCols={ec}
      setPivotRowDims={setR}
      setPivotColDims={setC}
      setPivotHeatMap={setHeat}
      setPivotShowOrders={setLines}
      setPivotRowSearch={setSearch}
      setExpandedRows={setEr}
      setExpandedCols={setEc}
      onCellClick={() => {}}
    />
  );
}

describe('PivotView', () => {
  it('renders one Total row at the bottom and the Total column last', () => {
    render(<Harness rowDims={['product']} colDims={['warehouse']} />);
    const table = screen.getByRole('table');
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent?.trim());
    expect(headers).toEqual(['Product', 'Depot', 'Main', 'Total']);
    const bodyRows = within(table).getAllByRole('row').slice(1);
    expect(
      bodyRows.map((r) => r.querySelector('th,td')?.textContent?.trim())
    ).toEqual(['Gin', 'Total']);
    expect(
      within(bodyRows[1])
        .getAllByRole('cell')
        .map((c) => c.textContent?.trim())
    ).toEqual(['7', '5', '12']);
    expect(table.textContent).not.toContain('□');
  });

  it('expands a third row level from the row toggles', () => {
    render(<Harness rowDims={['warehouse', 'product', 'size']} colDims={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand Main' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expand Gin' }));
    expect(screen.getByRole('rowheader', { name: '1L' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: '70cl' })).toBeTruthy();
    expect(
      screen.queryAllByRole('button', { name: /Add row grouping/ })
    ).toHaveLength(0);
  });
});
