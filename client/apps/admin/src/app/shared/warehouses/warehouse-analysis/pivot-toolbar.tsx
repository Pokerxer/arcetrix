'use client';

// app/shared/warehouses/warehouse-analysis/pivot-toolbar.tsx
// Pivot controls: row/column groupings, transpose, heat map, line counts,
// row search, exports and the visible-row summary.

import { useEffect, useRef, useState } from 'react';
import { PiCheck, PiFloppyDisk, PiMagnifyingGlass, PiShoppingCart, PiX } from 'react-icons/pi';
import {
  ALL_GROUP_ITEMS,
  fmtMeasureVal,
  type GroupByKey,
} from '../warehouse-analysis-helpers';
import type { PivotViewProps } from '../warehouse-analysis-pivot';
import { allExpandableRowIds, dimLabel, pathId, type PivotLayout } from './pivot-layout';
import { exportPivotCSV, exportPivotExcel } from './pivot-export';

function PivotDimDropdown({
  onAdd,
  existing,
  otherDims,
  title,
}: {
  onAdd: (k: GroupByKey) => void;
  existing: GroupByKey[];
  otherDims: GroupByKey[];
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-6 w-6 items-center justify-center rounded border border-dashed border-gray-300 text-gray-400 transition-colors hover:border-[#b20202] hover:text-[#b20202]"
        title={title}
        aria-label={title}
      >
        +
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-xl">
          <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
            Group by
          </p>
          {ALL_GROUP_ITEMS.map((g) => {
            const inThis = existing.includes(g.key);
            const inOther = otherDims.includes(g.key);
            const disabled = inThis || inOther;
            return (
              <button
                key={g.key}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onAdd(g.key);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors ${
                  disabled
                    ? 'cursor-not-allowed text-gray-300'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                {inThis ? (
                  <PiCheck className="h-3.5 w-3.5 shrink-0 text-gray-300" />
                ) : inOther ? (
                  <span className="w-3.5 shrink-0 text-[9px] text-gray-300">
                    ↔
                  </span>
                ) : (
                  <span className="w-3.5" />
                )}
                {g.label}
                {inOther && (
                  <span className="ml-auto text-[9px] text-gray-300">
                    other axis
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}


function DimChip({
  label,
  tone,
  onRemove,
}: {
  label: string;
  tone: 'row' | 'col';
  onRemove: () => void;
}) {
  return (
    <span
      className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${
        tone === 'row'
          ? 'border-teal-200 bg-teal-50 text-teal-700'
          : 'border-indigo-200 bg-indigo-50 text-indigo-700'
      }`}
    >
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} grouping`}
        className="ml-0.5 rounded opacity-60 hover:text-red-500 hover:opacity-100"
      >
        <PiX className="h-3 w-3" />
      </button>
    </span>
  );
}

const smallBtn =
  'rounded px-1.5 py-0.5 text-[10px] text-gray-500 hover:bg-gray-100 hover:text-gray-700';

export default function PivotToolbar({
  pivotData: p,
  pivotRowDims,
  pivotColDims,
  measure,
  pivotHeatMap,
  pivotShowOrders,
  pivotRowSearch,
  setPivotRowDims,
  setPivotColDims,
  setPivotHeatMap,
  setPivotShowOrders,
  setPivotRowSearch,
  setExpandedRows,
  setExpandedCols,
  fallbackRowDim = 'warehouse',
  layout,
  visibleTopRows,
}: PivotViewProps & { layout: PivotLayout | null; visibleTopRows: number }) {
  const canExpandRow = pivotRowDims.length >= 2;
  const canExpandCol = pivotColDims.length >= 2;
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-2.5">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Rows</span>
        {pivotRowDims.map((d, i) => (
          <DimChip
            key={d}
            label={dimLabel(d)}
            tone="row"
            onRemove={() => {
              setPivotRowDims((prev) => prev.filter((_, j) => j !== i));
              setExpandedRows(new Set());
            }}
          />
        ))}
        {pivotRowDims.length < 3 && (
          <PivotDimDropdown
            title="Add row grouping"
            existing={pivotRowDims}
            otherDims={pivotColDims}
            onAdd={(k) => {
              setPivotRowDims((prev) => [...prev, k]);
              setExpandedRows(new Set());
            }}
          />
        )}
        {canExpandRow && p && p.rowVals0.length > 0 && (
          <div className="flex gap-0.5">
            <button
              type="button"
              className={smallBtn}
              onClick={() => setExpandedRows(allExpandableRowIds(p, pivotRowDims))}
            >
              Expand all
            </button>
            <button type="button" className={smallBtn} onClick={() => setExpandedRows(new Set())}>
              Collapse all
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        title="Swap rows and columns"
        aria-label="Swap rows and columns"
        onClick={() => {
          const r = pivotRowDims;
          const c = pivotColDims;
          // Columns nest two levels at most; swapping never leaves rows empty.
          setPivotRowDims(c.length > 0 ? c : [fallbackRowDim]);
          setPivotColDims(r.slice(0, 2));
          setExpandedRows(new Set());
          setExpandedCols(new Set());
        }}
        className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 text-gray-400 transition-colors hover:border-[#b20202] hover:text-[#b20202]"
      >
        ⇄
      </button>

      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Columns</span>
        {pivotColDims.map((d, i) => (
          <DimChip
            key={d}
            label={dimLabel(d)}
            tone="col"
            onRemove={() => {
              setPivotColDims((prev) => prev.filter((_, j) => j !== i));
              setExpandedCols(new Set());
            }}
          />
        ))}
        {pivotColDims.length < 2 && (
          <PivotDimDropdown
            title="Add column grouping"
            existing={pivotColDims}
            otherDims={pivotRowDims}
            onAdd={(k) => {
              setPivotColDims((prev) => [...prev, k]);
              setExpandedCols(new Set());
            }}
          />
        )}
        {canExpandCol && p && p.colVals0.length > 0 && (
          <div className="flex gap-0.5">
            <button
              type="button"
              className={smallBtn}
              onClick={() => setExpandedCols(new Set(p.colVals0.map((k) => pathId([k]))))}
            >
              Expand all
            </button>
            <button type="button" className={smallBtn} onClick={() => setExpandedCols(new Set())}>
              Collapse all
            </button>
          </div>
        )}
      </div>

      <div className="h-4 w-px bg-gray-200" />

      <button
        type="button"
        aria-pressed={pivotHeatMap}
        onClick={() => setPivotHeatMap((h) => !h)}
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
          pivotHeatMap
            ? 'border-orange-200 bg-orange-50 text-orange-700'
            : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
        }`}
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-sm"
          style={{
            background: pivotHeatMap ? 'linear-gradient(to right, #fef2f2, #b20202)' : '#e5e7eb',
          }}
        />
        Heat map
      </button>

      <button
        type="button"
        aria-pressed={pivotShowOrders}
        onClick={() => setPivotShowOrders((v) => !v)}
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
          pivotShowOrders
            ? 'border-sky-200 bg-sky-50 text-sky-700'
            : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
        }`}
      >
        <PiShoppingCart className="h-3 w-3" />
        Line counts
      </button>

      <label className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs shadow-sm">
        <PiMagnifyingGlass className="h-3 w-3 shrink-0 text-gray-400" />
        <input
          type="text"
          value={pivotRowSearch}
          onChange={(e) => setPivotRowSearch(e.target.value)}
          placeholder="Filter rows…"
          aria-label="Filter pivot rows"
          className="w-28 bg-transparent text-xs text-gray-700 outline-none placeholder:text-gray-300"
        />
        {pivotRowSearch && (
          <button
            type="button"
            aria-label="Clear row filter"
            onClick={() => setPivotRowSearch('')}
            className="text-gray-300 hover:text-gray-500"
          >
            <PiX className="h-3 w-3" />
          </button>
        )}
      </label>

      {p && layout && layout.rows.length > 0 && (
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => exportPivotCSV(p, pivotRowDims, layout, measure)}
            className="flex items-center gap-1.5 rounded-l-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-500 shadow-sm transition-colors hover:bg-gray-50 hover:text-gray-700"
          >
            <PiFloppyDisk className="h-3 w-3" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportPivotExcel(p, pivotRowDims, layout)}
            className="flex items-center gap-1.5 rounded-r-lg border border-l-0 border-gray-200 bg-white px-2.5 py-1.5 text-xs text-emerald-600 shadow-sm transition-colors hover:bg-emerald-50"
          >
            <PiFloppyDisk className="h-3 w-3" />
            Excel
          </button>
        </div>
      )}

      <div className="ml-auto text-xs text-gray-400">
        {p ? (
          <>
            <span className="font-semibold text-gray-700">{visibleTopRows}</span>
            {visibleTopRows !== p.rowVals0.length && ` of ${p.rowVals0.length}`}{' '}
            {p.rowVals0.length === 1 ? 'row' : 'rows'} ·{' '}
            <span className="font-semibold text-gray-700">{fmtMeasureVal(p.grandTotal, measure)}</span>
          </>
        ) : (
          'Loading…'
        )}
      </div>
    </div>
  );
}
