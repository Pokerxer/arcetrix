'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useMemo } from 'react';
import { PiX, type PiPercent } from 'react-icons/pi';
import { isVoided, type ReportOrder } from '../report-totals';
import { computeKpis, lineEconomics, METHOD_LABEL, paymentAttribution, type AnalysisKpis } from './measures';
import { useAnalysisMoney } from './money';
import { WarehouseTaxSummary } from './warehouse-tax-summary';

export type Widget = {
  label: string;
  metric: keyof AnalysisKpis;
  icon: typeof PiPercent;
  color: string;
  count?: boolean;
  source?: 'Customer sales' | 'Warehouse transfers';
  note?: (kpis: AnalysisKpis, money: (value: number) => string) => string;
};

function isActive(order: ReportOrder) {
  return !isVoided(order) && order.status !== 'cancelled' && order.status !== 'hold';
}

export function widgetValue(
  widget: Widget,
  kpis: AnalysisKpis,
  orders: ReportOrder[],
  money: (value: number) => string
) {
  if (widget.metric === 'totalProfit' && kpis.uncostedLines > 0) {
    const hasCost = orders.some(order =>
      isActive(order) && order.items?.some(item => lineEconomics(item).costed)
    );
    if (!hasCost) return 'Unavailable';
  }
  return widget.count ? kpis[widget.metric].toLocaleString() : money(kpis[widget.metric]);
}

function groupOrders(orders: ReportOrder[], widget: Widget, warehouse: boolean) {
  const groups = new Map<string, { label: string; orders: ReportOrder[] }>();
  const byDestination = widget.source === 'Warehouse transfers';
  const bySource = warehouse && !widget.source;
  const column = byDestination ? 'Destination warehouse' : bySource ? 'Source' : 'Payment method';
  const matches = widget.metric === 'voidedOrders' ? isVoided : isActive;

  for (const order of orders) {
    if (!matches(order)) continue;
    let key: string;
    let label: string;
    if (byDestination) {
      label = order.analysisDestination || 'Destination unavailable';
      key = order.analysisDestinationId || label;
    } else if (bySource) {
      key = label = order.analysisSource || 'Customer sales';
    } else {
      key = paymentAttribution(order).method;
      label = METHOD_LABEL[key] || key;
    }
    const group = groups.get(key) ?? { label, orders: [] };
    group.orders.push(order);
    groups.set(key, group);
  }

  return {
    column,
    rows: [...groups].map(([key, group]) => ({
      key,
      ...group,
      kpis: computeKpis(group.orders),
    })).sort((a, b) => a.label.localeCompare(b.label)),
  };
}

export function WidgetBreakdown({
  widget,
  orders,
  totals,
  warehouse,
  onClose,
}: {
  widget: Widget;
  orders: ReportOrder[];
  totals: AnalysisKpis;
  warehouse: boolean;
  onClose: () => void;
}) {
  const { formatCurrency } = useAnalysisMoney();
  const warehouseTax = warehouse && widget.metric === 'taxCollected';
  const breakdown = useMemo(
    () => warehouseTax ? null : groupOrders(orders, widget, warehouse),
    [orders, widget, warehouse, warehouseTax]
  );
  const note = widget.note?.(totals, formatCurrency);

  return (
    <Dialog open onClose={onClose} className="relative z-[100]">
      <DialogBackdrop className="fixed inset-0 bg-black/25" />
      <DialogPanel className="fixed inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-white shadow-2xl">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 sm:px-6">
          <div>
            <DialogTitle className="text-base font-bold text-gray-900">
              {widget.label} breakdown
            </DialogTitle>
            <p className="mt-1 text-xl font-bold tabular-nums text-gray-900">
              {widgetValue(widget, totals, orders, formatCurrency)}
            </p>
            {note && <p className="mt-1 text-sm text-gray-600">{note}</p>}
          </div>
          <button
            type="button"
            aria-label="Close breakdown"
            data-autofocus
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]"
          >
            <PiX aria-hidden="true" className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {breakdown ? (
            breakdown.rows.length > 0 ? (
              <table className="w-full text-sm tabular-nums">
                <thead className="border-b border-gray-200 text-xs text-gray-600">
                  <tr>
                    <th scope="col" className="py-2 text-left">{breakdown.column}</th>
                    <th scope="col" className="py-2 pl-3 text-right">{widget.label}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {breakdown.rows.map(row => (
                    <tr key={row.key}>
                      <th scope="row" className="py-3 text-left font-medium text-gray-800">{row.label}</th>
                      <td className="py-3 pl-3 text-right">
                        <span className="font-semibold text-gray-900">
                          {widgetValue(widget, row.kpis, row.orders, formatCurrency)}
                        </span>
                        {widget.note && (
                          <span className="mt-0.5 block text-xs text-gray-600">
                            {widget.note(row.kpis, formatCurrency)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="rounded-lg bg-gray-50 px-3 py-4 text-sm text-gray-600">
                No activity matches these filters.
              </p>
            )
          ) : (
            <WarehouseTaxSummary orders={orders} />
          )}
        </div>
      </DialogPanel>
    </Dialog>
  );
}
