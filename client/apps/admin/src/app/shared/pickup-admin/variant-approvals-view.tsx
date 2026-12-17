'use client';
// A3 — Variant approvals for one branch. Approval (manual) and eligibility
// (computed by the server) are separate columns. Opens A4 for pricing.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from 'rizzui';
import toast from 'react-hot-toast';
import PageHeader from '@/app/shared/page-header';
import { routes } from '@/config/routes';
import { useTenantRecord } from '@/app/shared/ecommerce/tenant/use-tenant-record';
import { pickupAdminApi } from './api';
import { describePickupError, isAbortError, PickupApiError } from './errors';
import { formatFee, formatKobo } from './format';
import {
  approvalMeta,
  ELIGIBILITY_FILTERS,
  eligibilityMeta,
  reasonMeta,
  shelfSourceLabel,
} from './labels';
import PricingDrawer from './pricing-drawer';
import { needsPricingFirst } from './pricing-form';
import { pickupRoutes } from './query';
import type {
  ApprovalStatus,
  EligibilityFilter,
  VariantPage,
  VariantRow,
} from './types';
import {
  Chip,
  ErrorPanel,
  PickupAdminGate,
  ReasonDialog,
  tdClass,
  thClass,
} from './ui';

const PAGE_SIZE = 50;

export default function VariantApprovalsView({
  tenantId,
  shopId,
}: {
  tenantId: string;
  shopId: string;
}) {
  return (
    <PickupAdminGate>
      {(token) => (
        <VariantApprovals token={token} tenantId={tenantId} shopId={shopId} />
      )}
    </PickupAdminGate>
  );
}

function VariantApprovals({
  token,
  tenantId,
  shopId,
}: {
  token: string;
  tenantId: string;
  shopId: string;
}) {
  const { tenant } = useTenantRecord(tenantId);
  const tenantName = tenant?.name || 'Vendor';
  const [branchName, setBranchName] = useState('Branch');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<EligibilityFilter>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<VariantPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pricingKey, setPricingKey] = useState<string | null>(null);
  const [approval, setApproval] = useState<{
    row: VariantRow;
    status: ApprovalStatus;
  } | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    pickupAdminApi
      .overview(token, tenantId, ac.signal)
      .then((o) =>
        setBranchName(
          o.branches.find((b) => b.shopId === shopId)?.name ?? 'Branch'
        )
      )
      .catch(() => undefined);
    return () => ac.abort();
  }, [token, tenantId, shopId]);

  // Debounce typed search into the query.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    setLoading(true);
    setError(null);
    try {
      const result = await pickupAdminApi.variants(
        token,
        tenantId,
        shopId,
        { q: query, eligibility: filter, page, limit: PAGE_SIZE },
        ac.signal
      );
      if (!ac.signal.aborted) setData(result);
    } catch (err) {
      if (!isAbortError(err)) setError(describePickupError(err));
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  }, [token, tenantId, shopId, query, filter, page]);

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load]);

  const rows = data?.rows ?? [];
  const pricingRow = rows.find((r) => r.variantKey === pricingKey) ?? null;
  const pages = data
    ? Math.max(1, Math.ceil(data.total / (data.limit || PAGE_SIZE)))
    : 1;

  function requestApproval(row: VariantRow, status: ApprovalStatus) {
    if (status === 'approved' && needsPricingFirst(row)) {
      toast('Set pricing and verify the shelf price before approving.');
      setPricingKey(row.variantKey);
      return;
    }
    setApproval({ row, status });
  }

  async function saveApproval(reason: string) {
    if (!approval) return;
    let updated: VariantRow;
    try {
      updated = await pickupAdminApi.setApproval(
        token,
        tenantId,
        shopId,
        approval.row.variantKey,
        { status: approval.status, reason }
      );
    } catch (err) {
      if (err instanceof PickupApiError && err.code === 'PRICING_REQUIRED') {
        // Server says terms are missing/unaccepted: go straight to A4.
        toast.error(describePickupError(err));
        setPricingKey(approval.row.variantKey);
        setApproval(null);
        return;
      }
      throw new Error(describePickupError(err));
    }
    toast.success(
      `${approval.row.productName}: ${approvalMeta(approval.status).label.toLowerCase()}.`
    );
    setApproval(null);
    if (updated && typeof updated === 'object' && updated.variantKey === approval.row.variantKey)
      setData((prev) =>
        prev ? { ...prev, rows: prev.rows.map((r) => (r.variantKey === updated.variantKey ? updated : r)) } : prev
      );
    else await load();
  }

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title={`${branchName} · Variant approvals`}
        breadcrumb={[
          { href: routes.eCommerce.tenants, name: 'Tenants' },
          { href: routes.eCommerce.tenantDetails(tenantId), name: tenantName },
          { href: pickupRoutes.tenant(tenantId), name: 'Pickup' },
          { name: branchName },
        ]}
      >
        <Link
          href={pickupRoutes.audit(tenantId, shopId)}
          className="mt-3 inline-block"
        >
          <Button variant="outline">History</Button>
        </Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search product or size"
          placeholder="Search product, size"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-sm rounded-lg border px-3 py-2 text-sm"
        />
        <div
          role="group"
          aria-label="Filter variants"
          className="flex flex-wrap gap-2"
        >
          {ELIGIBILITY_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => {
                setFilter(f.value);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium focus-visible:ring-2 focus-visible:ring-[#b20202]/30 ${filter === f.value ? 'border-[#b20202] bg-[#b20202]/10 text-[#b20202]' : 'border-gray-200 text-gray-600'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {rows.some((r) => r.approval === 'approved' && !r.eligible) && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Ineligible variants are hidden from checkout only for that item. The
          vendor and other variants stay on. Existing reservations remain
          visible.
        </p>
      )}
      {error && <ErrorPanel message={error} onRetry={() => void load()} />}

      {loading && !data ? (
        <div
          className="h-40 animate-pulse rounded-xl bg-gray-100"
          aria-label="Loading variants"
        />
      ) : rows.length === 0 && !error ? (
        <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">
          {query
            ? `No variant matches “${query}”.`
            : filter === 'all'
              ? `No variants found at ${branchName}.`
              : 'No variants in this filter. Approving the branch did not approve any product.'}
        </p>
      ) : (
        <div
          className={`overflow-x-auto rounded-xl border bg-white ${loading ? 'opacity-60' : ''}`}
        >
          <table className="w-full min-w-[1100px]">
            <thead className="bg-gray-50">
              <tr>
                {[
                  'Product',
                  'Variant / pack',
                  'POS price',
                  'Shelf',
                  'Pickup total',
                  'Vendor payout',
                  'Fee (est.)',
                  'Est. DH margin',
                  'Stock',
                  'Approval',
                  'Eligibility',
                  'Actions',
                ].map((h) => (
                  <th key={h} scope="col" className={thClass}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((row) => (
                <tr key={row.variantKey}>
                  <td className={`${tdClass} font-medium text-gray-900`}>
                    {row.productName}
                  </td>
                  <td className={tdClass}>
                    {row.sizeLabel} {row.packLabel}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {formatKobo(row.posPriceMinor)}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {row.shelf ? formatKobo(row.shelf.priceMinor) : '—'}
                    <span
                      className={`block text-xs ${row.shelf ? 'text-emerald-700' : 'text-amber-700'}`}
                    >
                      {row.shelf
                        ? `verified · ${shelfSourceLabel(row.shelf.source)}`
                        : 'unverified'}
                    </span>
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {formatKobo(row.pickupPriceMinor)}
                    {row.cappedByShelf && (
                      <span className="block text-xs text-gray-500">capped at shelf</span>
                    )}
                    {row.agreement && (
                      <span className="block text-xs text-gray-500">terms v{row.agreement.version}</span>
                    )}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {formatKobo(row.vendorPayoutMinor)}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {formatFee(row.feeEstimateMinor)}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {formatKobo(row.marginMinor)}
                    {row.commissionMinor !== null && (
                      <span className="block text-xs text-gray-500">retains {formatKobo(row.commissionMinor)}</span>
                    )}
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {row.stock ?? '—'}
                  </td>
                  <td className={tdClass}>
                    <Chip meta={approvalMeta(row.approval)} />
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-col items-start gap-1">
                      <Chip meta={eligibilityMeta(row)} />
                      {row.approval === 'approved' &&
                        !row.eligible &&
                        row.reasons.map((r) => (
                          <Chip key={r} meta={reasonMeta(r)} />
                        ))}
                    </div>
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap gap-1">
                      {row.approval !== 'approved' && (
                        <Button
                          size="sm"
                          onClick={() => requestApproval(row, 'approved')}
                        >
                          Approve
                        </Button>
                      )}
                      {row.approval === 'approved' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => requestApproval(row, 'paused')}
                        >
                          Pause
                        </Button>
                      )}
                      {row.approval !== 'not_approved' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => requestApproval(row, 'not_approved')}
                        >
                          Revoke
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPricingKey(row.variantKey)}
                      >
                        Pricing
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-gray-500">
        Fee is an estimate until a payment provider reports the actual fee.
      </p>
      {data && pages > 1 && (
        <nav
          className="flex items-center justify-between text-sm"
          aria-label="Variant pages"
        >
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {data.page} of {pages} · {data.total} variants
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages || loading}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}

      <PricingDrawer
        token={token}
        tenantId={tenantId}
        shopId={shopId}
        branchName={branchName}
        row={pricingRow}
        onClose={() => setPricingKey(null)}
        onSaved={(saved) => {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  rows: prev.rows.map((r) =>
                    r.variantKey === saved.variantKey ? saved : r
                  ),
                }
              : prev
          );
          setPricingKey(null);
        }}
        onShelfSaved={load}
      />
      <ReasonDialog
        open={approval !== null}
        tone={approval?.status === 'approved' ? 'brand' : 'danger'}
        title={
          approval?.status === 'approved'
            ? `Approve ${approval.row.productName} for pickup at ${branchName}?`
            : approval?.status === 'paused'
              ? `Pause ${approval?.row.productName} at ${branchName}?`
              : `Revoke approval for ${approval?.row.productName ?? ''}?`
        }
        confirmLabel={
          approval?.status === 'approved'
            ? 'Approve for pickup'
            : approval?.status === 'paused'
              ? 'Pause'
              : 'Revoke'
        }
        onCancel={() => setApproval(null)}
        onConfirm={saveApproval}
      >
        <p>
          Applies to this exact variant and pack at {branchName} only. Other
          sizes, packs and branches are unchanged. Existing reservations remain
          visible.
        </p>
      </ReasonDialog>
    </div>
  );
}
