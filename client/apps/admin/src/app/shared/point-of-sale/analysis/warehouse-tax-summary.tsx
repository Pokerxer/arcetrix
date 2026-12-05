'use client';

import { useMemo } from 'react';
import { taxCollected, type ReportOrder } from '../report-totals';
import { useAnalysisMoney } from './money';

export function WarehouseTaxSummary({ orders }: { orders: ReportOrder[] }) {
  const { formatCurrency } = useAnalysisMoney();
  const rows = useMemo(() => {
    const sales = { label: 'Customer sales', charged: 0, returns: 0 };
    const transfers = { label: 'Warehouse transfers', charged: 0, returns: 0 };
    for (const order of orders) {
      if (
        order.isVoided ||
        ['voided', 'cancelled', 'hold'].includes(order.status || '')
      )
        continue;
      const bucket =
        order.analysisSource === 'Warehouse transfers' ? transfers : sales;
      const minor = Math.round(taxCollected(order) * 100);
      if (minor < 0) bucket.returns -= minor;
      else bucket.charged += minor;
    }
    return [
      sales,
      transfers,
      {
        label: 'Total tax',
        charged: sales.charged + transfers.charged,
        returns: sales.returns + transfers.returns,
      },
    ];
  }, [orders]);
  return (
    <section
      aria-label="Warehouse tax summary"
      className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
    >
      <h3 className="text-sm font-semibold text-gray-800">Tax summary</h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[380px] text-sm tabular-nums">
          <thead className="border-b border-gray-100 text-xs text-gray-500">
            <tr>
              <th scope="col" className="py-2 pr-3 text-left">
                Source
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
            {rows.map(({ label, charged, returns }) => (
              <tr key={label}>
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  {label}
                </th>
                <td className="px-3 py-2 text-right">
                  {formatCurrency(charged / 100)}
                </td>
                <td className="px-3 py-2 text-right">
                  {formatCurrency(returns / 100)}
                </td>
                <td className="py-2 pl-3 text-right font-semibold">
                  {formatCurrency((charged - returns) / 100)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-gray-600">
        Tax on returns is allocated from the original transaction by quantity.
      </p>
    </section>
  );
}
