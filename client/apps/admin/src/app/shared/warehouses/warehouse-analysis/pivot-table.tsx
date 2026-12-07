'use client';

// app/shared/warehouses/warehouse-analysis/pivot-table.tsx
// The pivot grid: nested row headers (any depth), one or two header rows of
// columns with per-group subtotals, a closing Total column and Total row.
// Layout comes from pivot-layout.ts — the same model the exports use.

import { PiCaretDown, PiCaretRight, PiTable } from 'react-icons/pi';
import { fmtMeasureVal } from '../warehouse-analysis-helpers';
import type { PivotViewProps } from '../warehouse-analysis-pivot';
import { dimLabel, pathId, pivotLabel, type PivotLayout } from './pivot-layout';

function toggle(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export default function PivotTable({
  pivotData: p,
  pivotRowDims,
  measure,
  pivotHeatMap,
  pivotShowOrders,
  pivotRowSearch,
  setExpandedRows,
  setExpandedCols,
  onCellClick,
  layout,
}: PivotViewProps & { layout: PivotLayout | null }) {
  if (!p || !layout || p.rowVals0.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-20">
        <PiTable className="h-10 w-10 text-gray-200" />
        <p className="text-sm text-gray-400">
          {pivotRowDims.length === 0 ? 'Add a row grouping to start' : 'No data for the selected filters'}
        </p>
      </div>
    );
  }
  if (layout.rows.length === 0) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-gray-400">
        No rows match&nbsp;<span className="font-medium text-gray-600">&quot;{pivotRowSearch}&quot;</span>
      </div>
    );
  }

  // Heat scale over every visible body cell (not totals), at every depth.
  let maxCell = 0;
  layout.rows.forEach((r) =>
    layout.leaves.forEach((c) => {
      if (!c.isTotal) maxCell = Math.max(maxCell, p.getValue(r.path, c.path));
    }),
  );
  const heat = (val: number) =>
    pivotHeatMap && maxCell > 0 && val > 0
      ? { backgroundColor: `rgba(178,2,2,${Math.max(0.04, (val / maxCell) * 0.26)})` }
      : undefined;

  const title = (rPath: string[], cPath: string[]) => {
    const r = rPath.map((k) => pivotLabel(p, k)).join(' › ');
    const c = cPath.map((k) => pivotLabel(p, k)).join(' › ');
    if (!r && !c) return 'Grand Total';
    return r && c ? `${r} × ${c}` : r || c;
  };

  const cell = (rPath: string[], cPath: string[], isTotal: boolean, footer = false) => {
    const val = p.getValue(rPath, cPath);
    const lines = pivotShowOrders ? p.getOrderCount(rPath, cPath) : 0;
    const showShare = cPath.length === 0 && !footer && p.grandTotal > 0;
    const base = `border-b border-r border-gray-100 px-3 py-2 text-right tabular-nums ${
      isTotal || footer ? 'bg-gray-50 font-semibold text-gray-800' : 'text-gray-700'
    }`;
    if (val === 0 && p.getOrderCount(rPath, cPath) === 0) {
      return (
        <td key={pathId(cPath)} className={base}>
          <span className="text-gray-300">—</span>
        </td>
      );
    }
    return (
      <td
        key={pathId(cPath)}
        className={`${base} cursor-pointer hover:brightness-95`}
        style={isTotal || footer ? undefined : heat(val)}
        title={title(rPath, cPath)}
        onClick={() => {
          const list = p.getOrders(rPath, cPath);
          if (list.length > 0) onCellClick(list, title(rPath, cPath));
        }}
      >
        <div className="text-xs">{fmtMeasureVal(val, measure)}</div>
        {showShare && (
          <div className="text-[10px] font-normal text-gray-400">
            {((val / p.grandTotal) * 100).toFixed(1)}%
          </div>
        )}
        {lines > 0 && (
          <div className="text-[10px] font-normal text-gray-400">
            {lines} line{lines === 1 ? '' : 's'}
          </div>
        )}
      </td>
    );
  };

  const headerRowTop = (i: number) => (i === 0 ? 'top-0' : 'top-[37px]');

  return (
    <div className="overflow-auto" style={{ maxHeight: '75vh' }}>
      <table className="min-w-full border-separate border-spacing-0 text-xs">
        <thead>
          {layout.header.map((cells, hi) => (
            <tr key={hi}>
              {hi === 0 && (
                <th
                  rowSpan={layout.header.length}
                  scope="col"
                  className="sticky left-0 top-0 z-30 min-w-[260px] border-b border-r border-gray-200 bg-gray-50 px-4 py-2.5 text-left align-bottom text-[10px] font-bold uppercase tracking-wider text-[#b20202]"
                >
                  {pivotRowDims.map(dimLabel).join(' › ')}
                </th>
              )}
              {cells.map((h) => (
                <th
                  key={`${pathId(h.path)}:${h.isTotal}`}
                  scope="col"
                  colSpan={h.colSpan}
                  rowSpan={h.rowSpan}
                  className={`sticky ${headerRowTop(hi)} z-20 min-w-[110px] border-b border-r border-gray-200 px-3 py-2.5 align-bottom font-semibold ${
                    h.isTotal ? 'bg-gray-100 text-right text-gray-800' : 'bg-white text-gray-700'
                  } ${h.colSpan > 1 ? 'text-center' : 'text-right'}`}
                >
                  <span className="inline-flex items-center gap-1">
                    {h.expandable && (
                      <button
                        type="button"
                        aria-label={`${h.expanded ? 'Collapse' : 'Expand'} ${h.label}`}
                        aria-expanded={h.expanded}
                        onClick={() => setExpandedCols((prev) => toggle(prev, pathId(h.path)))}
                        className="flex h-4 w-4 items-center justify-center rounded text-gray-500 hover:text-[#b20202]"
                      >
                        {h.expanded ? <PiCaretDown className="h-3 w-3" /> : <PiCaretRight className="h-3 w-3" />}
                      </button>
                    )}
                    {h.label}
                  </span>
                </th>
              ))}
            </tr>
          ))}
        </thead>

        <tbody>
          {layout.rows.map((r) => (
            <tr key={pathId(r.path)} className={r.depth === 0 ? 'bg-white' : 'bg-[#fbfaf8]'}>
              <th
                scope="row"
                className={`sticky left-0 z-10 border-b border-r border-gray-100 py-2 pr-4 text-left ${
                  r.depth === 0 ? 'bg-white font-medium text-gray-800' : 'bg-[#fbfaf8] font-normal text-gray-600'
                }`}
                style={{ paddingLeft: 16 + r.depth * 20 }}
              >
                <span className="flex items-center gap-1.5">
                  {r.expandable ? (
                    <button
                      type="button"
                      aria-label={`${r.expanded ? 'Collapse' : 'Expand'} ${r.label}`}
                      aria-expanded={r.expanded}
                      onClick={() => setExpandedRows((prev) => toggle(prev, pathId(r.path)))}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-gray-500 hover:text-[#b20202]"
                    >
                      {r.expanded ? <PiCaretDown className="h-3 w-3" /> : <PiCaretRight className="h-3 w-3" />}
                    </button>
                  ) : (
                    pivotRowDims.length > 1 && <span className="w-4 shrink-0" aria-hidden />
                  )}
                  <span className="break-words leading-snug" style={{ maxWidth: 240 }}>
                    {r.label}
                  </span>
                </span>
              </th>
              {layout.leaves.map((c) => cell(r.path, c.path, c.isTotal))}
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr>
            <th
              scope="row"
              className="sticky bottom-0 left-0 z-20 border-r border-t-2 border-gray-200 bg-gray-100 px-4 py-2.5 text-left text-xs font-bold text-gray-800"
            >
              Total
            </th>
            {layout.leaves.map((c) => (
              <td
                key={pathId(c.path)}
                className="sticky bottom-0 z-10 border-r border-t-2 border-gray-200 bg-gray-100 px-3 py-2.5 text-right text-xs font-bold tabular-nums text-gray-900"
              >
                {fmtMeasureVal(p.getValue([], c.path), measure)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
