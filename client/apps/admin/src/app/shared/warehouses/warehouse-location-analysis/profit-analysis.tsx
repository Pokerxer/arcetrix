'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PiArrowsClockwise } from 'react-icons/pi';
import { routes } from '@/config/routes';
import POSOrderAnalysis from '../../point-of-sale/pos-order-analysis';
import {
  getWarehouseProfitEvents,
  type ProfitCurrency,
  type WarehouseProfitEvent,
} from '@/services/warehouseProfit.service';
import { toWarehouseAnalysisOrders } from './profit-workspace-orders';

const emptyEvents: WarehouseProfitEvent[] = [];

const dateInLagos = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Lagos',
});
const className =
  'rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]';

function initialScope() {
  const today = dateInLagos.format(new Date());
  return {
    start: `${today.slice(0, 7)}-01`,
    end: today,
    currency: 'NGN' as ProfitCurrency,
  };
}

export default function ProfitAnalysis({
  warehouseId,
  warehouseName,
  token,
}: {
  warehouseId: string;
  warehouseName?: string;
  token: string;
}) {
  const [scope, setScope] = useState(initialScope);
  const [applied, setApplied] = useState(scope);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);

  const request = useMemo(
    () => ({ warehouseId, token, applied, revision }),
    [warehouseId, token, applied, revision]
  );
  const [result, setResult] = useState<{
    request: typeof request;
    events?: WarehouseProfitEvent[];
    error?: string;
  }>();
  const activeResult = result?.request === request ? result : undefined;
  const events = activeResult?.events ?? emptyEvents;
  const error = activeResult?.error;
  const loading = !activeResult;
  const unapplied =
    scope.start !== applied.start ||
    scope.end !== applied.end ||
    scope.currency !== applied.currency;

  useEffect(() => {
    const controller = new AbortController();
    getWarehouseProfitEvents(
      request.warehouseId,
      request.token,
      request.applied,
      controller.signal
    ).then(
      (response) => {
        if (!controller.signal.aborted)
          setResult({ request, events: response.events });
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            request,
            error:
              reason instanceof Error
                ? reason.message
                : 'Unable to load warehouse activity',
          });
        }
      }
    );
    return () => controller.abort();
  }, [request]);

  const orders = useMemo(
    () =>
      toWarehouseAnalysisOrders(events, {
        id: warehouseId,
        name: warehouseName,
      }),
    [events, warehouseId, warehouseName]
  );

  const controls = (
    <div className="space-y-2">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (scope.start && scope.end && scope.start <= scope.end)
            setApplied({ ...scope });
        }}
      >
        <label className="grid gap-1 text-xs font-semibold text-gray-700">
          Report from
          <input
            className={className}
            type="date"
            required
            value={scope.start}
            max={scope.end}
            onChange={(event) =>
              setScope({ ...scope, start: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-gray-700">
          Report to
          <input
            className={className}
            type="date"
            required
            value={scope.end}
            min={scope.start}
            onChange={(event) =>
              setScope({ ...scope, end: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-gray-700">
          Currency
          <select
            className={className}
            value={scope.currency}
            onChange={(event) =>
              setScope({
                ...scope,
                currency: event.target.value as ProfitCurrency,
              })
            }
          >
            {['NGN', 'USD', 'EUR', 'GBP'].map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </select>
        </label>
        <button className={className} type="submit">
          Apply period
        </button>
        <button
          className={`${className} inline-flex items-center gap-1.5 disabled:opacity-40`}
          type="button"
          disabled={loading}
          onClick={refresh}
        >
          <PiArrowsClockwise aria-hidden="true" /> Refresh
        </button>
        <Link
          className="rounded-lg bg-[#b20202] px-4 py-2 text-sm font-semibold text-white hover:bg-[#920000]"
          href={`${routes.eCommerce.createStockTransfer}?sellFrom=${encodeURIComponent(warehouseId)}`}
        >
          Sell to warehouse
        </Link>
      </form>
      {unapplied && (
        <p className="text-sm text-gray-600">
          Showing {applied.currency} for {applied.start} to {applied.end}. Apply
          the period to update the report.
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm text-gray-600">
          Loading warehouse activity…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-white p-3 text-sm text-red-800"
        >
          {error}{' '}
          <button className={className} type="button" onClick={refresh}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
  const workspace = {
    orders,
    currency: applied.currency,
    controls,
    loading,
    unavailable: Boolean(error),
    scopeKey: warehouseId,
  };
  return <POSOrderAnalysis warehouse={workspace} />;
}
