'use client';

import { useId, useMemo, useState } from 'react';
import {
  PiArrowCounterClockwise,
  PiCaretRight,
  PiChartLineUp,
  PiHandCoins,
  PiPackage,
  PiPercent,
  PiShoppingCart,
  PiTag,
  PiTrendUp,
  PiWarningDiamond,
} from 'react-icons/pi';
import type { ReportOrder } from '../report-totals';
import { computeKpis, type AnalysisKpis } from './measures';
import { useAnalysisMoney } from './money';
import { WidgetBreakdown, widgetValue, type Widget } from './widget-breakdown';
import CurrencyGlyph from '@/components/currency-glyph';

const profit: Widget = {
  label: 'Gross Profit',
  metric: 'totalProfit',
  icon: PiChartLineUp,
  color: '#16a34a',
  note: (kpis) => kpis.uncostedLines
    ? `Source cost missing on ${kpis.uncostedLines} ${kpis.uncostedLines === 1 ? 'line' : 'lines'}`
    : `${kpis.marginPct.toFixed(1)}% margin`,
};

const customerProfit: Widget = {
  ...profit,
  label: 'Customer sales profit',
  source: 'Customer sales',
};
const transferProfit: Widget = {
  ...profit,
  label: 'Transfer profit',
  source: 'Warehouse transfers',
};

function reportWidgets(warehouse: boolean, hasVoided: boolean): Widget[] {
  const widgets: Widget[] = [
    {
      label: 'Net Revenue', metric: 'totalRevenue', icon: CurrencyGlyph, color: '#b20202',
      note: (kpis, money) => `Gross ${money(kpis.grossRevenue)}`,
    },
    { label: warehouse ? 'Net tax' : 'Tax Collected', metric: 'taxCollected', icon: PiPercent, color: '#0891b2' },
    {
      label: 'Total Orders', metric: 'totalOrders', icon: PiShoppingCart, color: '#4f46e5', count: true,
      note: (kpis) => `${kpis.uniqueCustomers} unique customers · ${kpis.walkInSales} walk-in`,
    },
    {
      label: 'Avg Order Value', metric: 'avgOrder', icon: PiTrendUp, color: '#059669',
      note: (kpis) => `Across ${kpis.totalOrders.toLocaleString()} orders`,
    },
    {
      label: 'Items Sold', metric: 'itemsSold', icon: PiPackage, color: '#f97316', count: true,
      note: (kpis) => `${kpis.avgItemsPerOrder.toFixed(1)} per order`,
    },
    {
      label: 'Returns & Refunds', metric: 'totalRefunds', icon: PiArrowCounterClockwise, color: '#ef4444',
      note: (kpis, money) => `${money(kpis.cashRefunded)} cash refunded`,
    },
    {
      label: 'Discounts Given', metric: 'totalDiscount', icon: PiTag, color: '#b77908',
      note: (kpis) => `${kpis.discountRate.toFixed(1)}% of gross`,
    },
    profit,
    {
      label: 'Gratuities', metric: 'totalTips', icon: PiHandCoins, color: '#7c3aed',
      note: (kpis, money) => `${money(kpis.totalRounding)} cash rounding`,
    },
  ];
  if (warehouse) widgets.push(customerProfit, transferProfit);
  if (hasVoided) widgets.push({
    label: 'Voided', metric: 'voidedOrders', icon: PiWarningDiamond, color: '#64748b', count: true,
    note: () => 'Excluded from sales totals',
  });
  return widgets;
}

export default function ReportWidgets({
  orders,
  kpis,
  warehouse,
}: {
  orders: ReportOrder[];
  kpis: AnalysisKpis;
  warehouse: boolean;
}) {
  const [selected, setSelected] = useState<string>();
  const summaryId = useId();
  const { fmtCompact, formatCurrency } = useAnalysisMoney();
  const widgets = useMemo(
    () => reportWidgets(warehouse, kpis.voidedOrders > 0).map(widget => {
      const scoped = widget.source
        ? orders.filter(order => order.analysisSource === widget.source)
        : orders;
      return { widget, scoped, totals: widget.source ? computeKpis(scoped) : kpis };
    }),
    [kpis, orders, warehouse]
  );
  const active = widgets.find(({ widget }) => widget.label === selected);

  return (
    <section aria-label="Report summary" className="px-6 pb-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {widgets.map(({ widget, scoped, totals }, index) => {
          const { icon: Icon, label, color } = widget;
          const money = widget.source || widget.metric === 'taxCollected' ? formatCurrency : fmtCompact;
          const note = widget.note?.(totals, money);
          const valueId = `${summaryId}-${index}`;
          const estimated = widget.source && scoped.some(order =>
            order.items?.some(item => item.reportCostEstimated)
          );
          return (
            <div key={label} className="min-w-0" role={widget.source ? 'region' : undefined} aria-label={widget.source ? label : undefined}>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`View ${label} breakdown`}
                aria-describedby={valueId}
                onClick={() => setSelected(label)}
                className="group flex h-full w-full flex-col items-start rounded-xl border border-gray-200 bg-white p-3 text-left shadow-sm transition-colors hover:border-gray-400 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202] sm:p-4"
              >
                <span className="mb-2 flex w-full items-center justify-between gap-2">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${color}15`, color }}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <PiCaretRight aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-500 group-hover:text-gray-900" />
                </span>
                <span className="text-xs font-semibold text-gray-600">{label}</span>
                <span id={valueId} className="mt-0.5 text-lg font-bold tabular-nums text-gray-900 [overflow-wrap:anywhere]">
                  {widgetValue(widget, totals, scoped, money)}
                </span>
                {note && <span className="mt-1 text-xs text-gray-600">{note}</span>}
                {estimated && <span className="mt-1 text-xs text-gray-600">Includes estimated source costs</span>}
              </button>
            </div>
          );
        })}
      </div>
      {active && (
        <WidgetBreakdown
          widget={active.widget}
          orders={active.scoped}
          totals={active.totals}
          warehouse={warehouse}
          onClose={() => setSelected(undefined)}
        />
      )}
    </section>
  );
}
