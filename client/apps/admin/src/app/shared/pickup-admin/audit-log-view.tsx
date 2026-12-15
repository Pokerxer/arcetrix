'use client';
// A6 — Pickup audit log for one vendor. Read-only; "Load older" pages with
// the server's `nextBefore` cursor. Rows expand to before → after.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'rizzui';
import PageHeader from '@/app/shared/page-header';
import { routes } from '@/config/routes';
import { useTenantRecord } from '@/app/shared/ecommerce/tenant/use-tenant-record';
import { pickupAdminApi } from './api';
import { describePickupError, isAbortError } from './errors';
import { formatDateTime } from './format';
import { AUDIT_ACTION_OPTIONS, auditActionLabel, auditResultMeta, humanizeCode } from './labels';
import { pickupRoutes } from './query';
import type { AuditRow, PickupBranch } from './types';
import {
  Chip,
  ErrorPanel,
  inputClass,
  PickupAdminGate,
  tdClass,
  thClass,
} from './ui';

export default function AuditLogView({
  tenantId,
  initialShopId,
}: {
  tenantId: string;
  initialShopId?: string;
}) {
  return (
    <PickupAdminGate>
      {(token) => (
        <AuditLog
          token={token}
          tenantId={tenantId}
          initialShopId={initialShopId ?? ''}
        />
      )}
    </PickupAdminGate>
  );
}

function snapshot(value: unknown): string {
  if (value === null || value === undefined) return '—';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function AuditLog({
  token,
  tenantId,
  initialShopId,
}: {
  token: string;
  tenantId: string;
  initialShopId: string;
}) {
  const { tenant } = useTenantRecord(tenantId);
  const tenantName = tenant?.name || 'Vendor';
  const [branches, setBranches] = useState<PickupBranch[]>([]);
  const [shopId, setShopId] = useState(initialShopId);
  const [action, setAction] = useState('');
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    pickupAdminApi
      .overview(token, tenantId, ac.signal)
      .then((o) => setBranches(o.branches))
      .catch(() => undefined);
    return () => ac.abort();
  }, [token, tenantId]);

  const load = useCallback(
    async (before: string | null) => {
      controller.current?.abort();
      const ac = new AbortController();
      controller.current = ac;
      setLoading(true);
      setError(null);
      try {
        const page = await pickupAdminApi.audit(
          token,
          tenantId,
          { limit: 50, before, shopId, action },
          ac.signal
        );
        if (ac.signal.aborted) return;
        setRows((prev) => (before ? [...prev, ...page.rows] : page.rows));
        setNextBefore(page.nextBefore);
      } catch (err) {
        if (!isAbortError(err)) setError(describePickupError(err));
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    },
    [token, tenantId, shopId, action]
  );

  useEffect(() => {
    void load(null);
    return () => controller.current?.abort();
  }, [load]);

  const branchName = (id: string | null) =>
    id ? (branches.find((b) => b.shopId === id)?.name ?? id) : 'Vendor';

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title={`Audit log · Inspect & Pay at Pickup · ${tenantName}`}
        breadcrumb={[
          { href: routes.eCommerce.tenants, name: 'Tenants' },
          { href: routes.eCommerce.tenantDetails(tenantId), name: tenantName },
          { href: pickupRoutes.tenant(tenantId), name: 'Pickup' },
          { name: 'Audit log' },
        ]}
      />
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          Branch
          <select
            className={`mt-1 ${inputClass}`}
            value={shopId}
            onChange={(e) => setShopId(e.target.value)}
          >
            <option value="">All</option>
            {branches.map((b) => (
              <option key={b.shopId} value={b.shopId}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Action
          <select
            className={`mt-1 ${inputClass}`}
            value={action}
            onChange={(e) => setAction(e.target.value)}
          >
            <option value="">All</option>
            {AUDIT_ACTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <ErrorPanel message={error} onRetry={() => void load(null)} />}
      {loading && rows.length === 0 ? (
        <div
          className="h-40 animate-pulse rounded-xl bg-gray-100"
          aria-label="Loading audit log"
        />
      ) : rows.length === 0 && !error ? (
        <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">
          No pickup changes recorded for this vendor.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full min-w-[820px]">
            <thead className="bg-gray-50">
              <tr>
                {['When', 'Who', 'Scope', 'What', 'Reason', ''].map((h) => (
                  <th key={h} scope="col" className={thClass}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((row) => (
                <Fragment key={row.id}>
                  <tr>
                    <td className={`${tdClass} whitespace-nowrap`}>
                      {formatDateTime(row.at)}
                    </td>
                    <td className={tdClass}>
                      {row.actor?.name || 'system'}
                      {row.actor?.role && (
                        <span className="block text-xs text-gray-500">
                          {humanizeCode(row.actor.role)}
                        </span>
                      )}
                    </td>
                    <td className={tdClass}>
                      {branchName(row.shopId)}
                      {row.variantKey && (
                        <span className="block break-all text-xs text-gray-500">
                          {row.variantKey}
                        </span>
                      )}
                    </td>
                    <td className={tdClass}>
                      {auditActionLabel(row.action)}
                      {auditResultMeta(row.result) && (
                        <span className="mt-1 block">
                          <Chip meta={auditResultMeta(row.result)!} title="This action was attempted but did not succeed" />
                        </span>
                      )}
                    </td>
                    <td className={tdClass}>{row.reason || '—'}</td>
                    <td className={tdClass}>
                      {(row.before !== null && row.before !== undefined) ||
                      (row.after !== null && row.after !== undefined) ? (
                        <Button
                          size="sm"
                          variant="text"
                          aria-expanded={expanded === row.id}
                          onClick={() =>
                            setExpanded(expanded === row.id ? null : row.id)
                          }
                        >
                          {expanded === row.id ? 'Hide' : 'Details'}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                  {expanded === row.id && (
                    <tr>
                      <td colSpan={6} className="bg-gray-50 px-3 py-3">
                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <p className="text-xs font-semibold text-gray-500">
                              Before
                            </p>
                            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-xs">
                              {snapshot(row.before)}
                            </pre>
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-gray-500">
                              After
                            </p>
                            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-xs">
                              {snapshot(row.after)}
                            </pre>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextBefore && (
        <Button
          variant="outline"
          isLoading={loading}
          onClick={() => void load(nextBefore)}
        >
          Load older
        </Button>
      )}
    </div>
  );
}
