'use client';

// app/shared/warehouses/warehouse-analysis-pivot.tsx
//
// Pivot-table view for warehouse analysis: hierarchical row/column dimensions,
// heat-mapped cells, expand/collapse and CSV/Excel export. Layout lives in
// warehouse-analysis/pivot-layout.ts (shared by the table and the exports);
// the toolbar and table are split into warehouse-analysis/pivot-*.tsx.

import { useMemo, type Dispatch, type SetStateAction } from 'react';
import type { StockRow } from '@/services/warehouseStock.service';
import {
  type Measure,
  type GroupByKey,
  type HierPivotResult,
} from './warehouse-analysis-helpers';
import PivotToolbar from './warehouse-analysis/pivot-toolbar';
import PivotTable from './warehouse-analysis/pivot-table';
import { buildPivotLayout, pivotLabel } from './warehouse-analysis/pivot-layout';

export interface PivotViewProps {
  pivotData: HierPivotResult | null;
  pivotRowDims: GroupByKey[];
  pivotColDims: GroupByKey[];
  measure: Measure;
  pivotHeatMap: boolean;
  pivotShowOrders: boolean;
  pivotRowSearch: string;
  expandedRows: Set<string>;
  expandedCols: Set<string>;
  setPivotRowDims: Dispatch<SetStateAction<GroupByKey[]>>;
  setPivotColDims: Dispatch<SetStateAction<GroupByKey[]>>;
  setPivotHeatMap: Dispatch<SetStateAction<boolean>>;
  setPivotShowOrders: Dispatch<SetStateAction<boolean>>;
  setPivotRowSearch: Dispatch<SetStateAction<string>>;
  setExpandedRows: Dispatch<SetStateAction<Set<string>>>;
  setExpandedCols: Dispatch<SetStateAction<Set<string>>>;
  onCellClick: (orders: StockRow[], title: string) => void;
  /** Row dimension used when transposing would leave no rows. */
  fallbackRowDim?: GroupByKey;
}

/** Top-level row keys whose label, or any descendant's label, matches. */
function matchingTopRows(p: HierPivotResult, depthLimit: number, query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return p.rowVals0;
  const matches = (path: string[]): boolean =>
    pivotLabel(p, path[path.length - 1]).toLowerCase().includes(q) ||
    (path.length < depthLimit && p.rowChildren(path).some((k) => matches([...path, k])));
  return p.rowVals0.filter((k) => matches([k]));
}

export function PivotView(props: PivotViewProps) {
  const { pivotData: p, pivotRowDims, pivotColDims, pivotRowSearch, expandedRows, expandedCols } =
    props;
  const topRows = useMemo(
    () => (p ? matchingTopRows(p, pivotRowDims.length, pivotRowSearch) : []),
    [p, pivotRowDims.length, pivotRowSearch],
  );
  const layout = useMemo(
    () =>
      p ? buildPivotLayout(p, pivotRowDims, pivotColDims, expandedRows, expandedCols, topRows) : null,
    [p, pivotRowDims, pivotColDims, expandedRows, expandedCols, topRows],
  );
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <PivotToolbar {...props} layout={layout} visibleTopRows={topRows.length} />
      <PivotTable {...props} layout={layout} />
    </div>
  );
}
