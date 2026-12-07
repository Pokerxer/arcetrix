'use client';

import { useMemo, useState } from 'react';
import { isVoided, taxCollected, type ReportOrder } from '../report-totals';
import { useAnalysisMoney } from './money';
import { warehouseProductIdentity } from './warehouse-scope';

const dimensions = {
  source: 'Source',
  product: 'Product',
  destination: 'Destination warehouse',
};
type Dimension = keyof typeof dimensions;
type TaxAmounts = { charged: number; returns: number };
const pageSize = 15;

function groupTax(orders: ReportOrder[], dimension: Dimension) {
  const rows = new Map<string, TaxAmounts & { label: string }>();
  const totals: TaxAmounts = { charged: 0, returns: 0 };

  const add = (key: string, label: string, minor: number) => {
    if (!minor) return;
    const row = rows.get(key) ?? { label, charged: 0, returns: 0 };
    const field = minor < 0 ? 'returns' : 'charged';
    row[field] += Math.abs(minor);
    totals[field] += Math.abs(minor);
    rows.set(key, row);
  };

  for (const order of orders) {
    if (
      isVoided(order) ||
      order.status === 'cancelled' ||
      order.status === 'hold'
    )
      continue;

    const transfer = order.analysisSource === 'Warehouse transfers';
    const source = transfer ? 'Warehouse transfers' : 'Customer sales';
    const destination = transfer
      ? order.analysisDestination || 'Destination unavailable'
      : source;
    const groupedByDestination = dimension === 'destination';
    const orderLabel = groupedByDestination ? destination : source;
    const orderKey =
      groupedByDestination && transfer
        ? `transfer:${order.analysisDestinationId || destination}`
        : source;

    let outstanding = Math.round(taxCollected(order) * 100);
    for (const item of order.items ?? []) {
      const line = Math.round((item.taxAmount ?? 0) * 100);
      if (!line) continue;
      outstanding -= line;
      if (dimension === 'product') {
        const label =
          item.analysisProductLabel ||
          [item.name, item.variant].filter(Boolean).join(' · ');
        add(warehouseProductIdentity(item) ?? label, label, line);
      } else {
        add(orderKey, orderLabel, line);
      }
    }
    if (dimension === 'product')
      add('unassigned-product', 'Unassigned product', outstanding);
    else add(orderKey, orderLabel, outstanding);
  }

  const sortedRows = [...rows.entries()].sort(([, left], [, right]) =>
    dimension === 'source'
      ? left.label.localeCompare(right.label)
      : right.charged + right.returns - (left.charged + left.returns) ||
        left.label.localeCompare(right.label)
  );
  return { rows: sortedRows, totals };
}

export function WarehouseTaxSummary({ orders }: { orders: ReportOrder[] }) {
  const { formatCurrency } = useAnalysisMoney();
  const [dimension, setDimension] = useState<Dimension>('source');
  const [page, setPage] = useState(1);
  const { rows, totals } = useMemo(
    () => groupTax(orders, dimension),
    [orders, dimension]
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstRow = (currentPage - 1) * pageSize;
  const amountCells = ({ charged, returns }: TaxAmounts) => (
    <>
      <td className="px-3 py-2 text-right">{formatCurrency(charged / 100)}</td>
      <td className="px-3 py-2 text-right">{formatCurrency(returns / 100)}</td>
      <td className="py-2 pl-3 text-right font-semibold">
        {formatCurrency((charged - returns) / 100)}
      </td>
    </>
  );

  return (
    <section aria-label="Warehouse tax summary">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-gray-600">
          Net tax is recorded tax less the tax reversed on returns.
        </p>
        <label className="grid gap-1 text-xs font-medium text-gray-700">
          Break down by
          <select
            className="rounded-lg border border-gray-200 bg-white py-1.5 pl-2 pr-8 text-sm"
            value={dimension}
            onChange={(event) => {
              setDimension(event.target.value as Dimension);
              setPage(1);
            }}
          >
            {Object.entries(dimensions).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 rounded-lg bg-gray-50 px-3 py-4 text-sm text-gray-600">
          No tax activity matches these filters.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[440px] text-sm tabular-nums">
            <thead className="border-b border-gray-100 text-xs text-gray-600">
              <tr>
                <th scope="col" className="py-2 pr-3 text-left">
                  {dimensions[dimension]}
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Tax recorded
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Tax on returns
                </th>
                <th scope="col" className="py-2 pl-3 text-right">
                  Net tax
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.slice(firstRow, firstRow + pageSize).map(([key, row]) => (
                <tr key={key}>
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    {row.label}
                  </th>
                  {amountCells(row)}
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-gray-200 bg-gray-50 font-semibold">
              <tr>
                <th scope="row" className="py-2 pr-3 text-left">
                  Total tax
                </th>
                {amountCells(totals)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {pageCount > 1 && (
        <nav
          aria-label="Tax breakdown pages"
          className="mt-3 flex items-center justify-end gap-3 text-xs text-gray-600"
        >
          <button
            type="button"
            className="rounded-lg border px-2 py-1 disabled:opacity-40"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>
          <span>
            {currentPage} of {pageCount}
          </span>
          <button
            type="button"
            className="rounded-lg border px-2 py-1 disabled:opacity-40"
            disabled={currentPage === pageCount}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
