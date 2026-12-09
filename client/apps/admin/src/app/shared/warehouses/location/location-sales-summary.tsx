'use client';

// Sales tab header of a location: POS takings across EVERY register that sells
// from this location, for a date range. Reuses GET /api/pos/reports/summary
// with shopId=all (owner/admin only, enforced by the server's shopFilter) and
// ?warehouse= (orders' immutable posWarehouse). The per-register order list
// below it stays in location-activity.tsx.
import { useEffect, useState } from 'react';
import { posApi } from '@/app/shared/point-of-sale/api';
import { getCurrencySymbol } from '@/lib/currency';

type Report = Awaited<ReturnType<typeof posApi.getReportSummary>>;

const naira = (value: number) =>
  `${getCurrencySymbol()}${value.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const day = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const METHODS: [string, string][] = [
  ['cash', 'Cash'],
  ['card', 'Card'],
  ['bank_transfer', 'Transfer'],
  ['mobile_money', 'Mobile money'],
  ['wallet', 'Wallet'],
  ['split', 'Split'],
];

export default function LocationSalesSummary({
  token,
  warehouseId,
  today = new Date(),
}: {
  token: string;
  warehouseId: string;
  /** Injected by tests; defaults to now. */
  today?: Date;
}) {
  const [dateTo, setDateTo] = useState(() => day(today));
  const [dateFrom, setDateFrom] = useState(() => {
    const from = new Date(today);
    from.setDate(from.getDate() - 29);
    return day(from);
  });
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !dateFrom || !dateTo) return;
    let cancelled = false;
    setReport(undefined);
    setError('');
    posApi
      .getReportSummary(token, {
        shopId: 'all',
        warehouse: warehouseId,
        dateFrom,
        dateTo,
      })
      .then((result) => {
        if (!cancelled) setReport(result);
      })
      .catch((failure) => {
        if (!cancelled)
          setError(
            failure instanceof Error ? failure.message : 'Could not load sales'
          );
      });
    return () => {
      cancelled = true;
    };
  }, [token, warehouseId, dateFrom, dateTo]);

  const totals = report?.totals;
  const hasSales = Boolean(
    totals && typeof totals.totalOrders === 'number' && totals.totalOrders > 0
  );
  const methods = METHODS.filter(
    ([key]) => (totals?.paymentTotals?.[key] ?? 0) > 0
  );

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto font-bold text-gray-900">
          Sales at this location
        </h2>
        <label className="text-xs font-medium text-gray-500">
          From
          <input
            type="date"
            value={dateFrom}
            max={dateTo}
            onChange={(event) => setDateFrom(event.target.value)}
            className="mt-1 block rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-900"
          />
        </label>
        <label className="text-xs font-medium text-gray-500">
          To
          <input
            type="date"
            value={dateTo}
            min={dateFrom}
            onChange={(event) => setDateTo(event.target.value)}
            className="mt-1 block rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-900"
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          {error}
        </p>
      )}
      {!report && !error && (
        <p role="status" className="mt-4 text-sm text-gray-500">
          Loading…
        </p>
      )}
      {report && !hasSales && (
        <p className="mt-4 text-sm text-gray-500">
          No POS sales at this location in this period.
        </p>
      )}
      {report && hasSales && totals && (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Net sales', naira(totals.netRevenue)],
              ['Orders', String(totals.totalOrders)],
              ['Average order', naira(totals.avgOrderValue)],
              ['Refunds', naira(totals.totalRefunds)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-gray-50 px-3 py-2">
                <dt className="text-xs uppercase tracking-wide text-gray-400">
                  {label}
                </dt>
                <dd className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {methods.length > 0 && (
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {methods.map(([key, label]) => (
                <div key={key} className="flex gap-1.5">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="font-semibold tabular-nums text-gray-900">
                    {naira(totals.paymentTotals[key])}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-2 text-xs text-gray-400">
            {totals.sessionCount} till session(s)
            {totals.voidedOrders ? ` · ${totals.voidedOrders} voided` : ''}.
            Gross {naira(totals.grossRevenue)}.
          </p>
        </>
      )}
      {report && (
        <p className="mt-2 text-xs text-gray-400">
          Counts sales recorded at this location. Older sales made before
          locations were recorded on each sale are not included.
        </p>
      )}
    </section>
  );
}
