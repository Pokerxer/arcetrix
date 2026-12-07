'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { routes } from '@/config/routes';
import POSOrderAnalysis from '../../point-of-sale/pos-order-analysis';
import { pastWarehouseYear, sameWarehouseScope } from '../../point-of-sale/analysis/warehouse-report-range';
import {
  getWarehouseProfitEvents,
  type WarehouseProfitEvent,
  type WarehouseProfitScope,
} from '@/services/warehouseProfit.service';
import { toWarehouseAnalysisOrders } from './profit-workspace-orders';

const emptyEvents: WarehouseProfitEvent[] = [];

const className =
  'rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]';

export default function ProfitAnalysis({
  warehouseId,
  warehouseName,
  token,
  active = true,
}: {
  warehouseId: string;
  warehouseName?: string;
  token: string;
  active?: boolean;
}) {
  const [applied, setApplied] = useState(pastWarehouseYear);
  const apply = useCallback((scope: WarehouseProfitScope) => setApplied(current =>
    sameWarehouseScope(current, scope) ? current : scope
  ), []);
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

  const status = (
    <>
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
    </>
  );
  const action = (
    <Link
      className="rounded-lg bg-[#b20202] px-4 py-2 text-sm font-semibold text-white hover:bg-[#920000]"
      href={`${routes.eCommerce.createStockTransfer}?sellFrom=${encodeURIComponent(warehouseId)}`}
    >
      Sell to warehouse
    </Link>
  );
  const workspace = {
    orders,
    period: applied,
    applyPeriod: apply,
    refresh,
    action,
    status,
    loading,
    unavailable: Boolean(error),
    scopeKey: warehouseId,
    active,
  };
  return <POSOrderAnalysis warehouse={workspace} />;
}
