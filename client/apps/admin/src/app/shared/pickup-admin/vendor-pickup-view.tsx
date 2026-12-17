'use client';
// A1 — Vendor → Inspect & Pay at Pickup: vendor switch, header counts and the
// branch table. Opens A2 (branch drawer) and A5 (vendor disable).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Button, Switch } from 'rizzui';
import toast from 'react-hot-toast';
import PageHeader from '@/app/shared/page-header';
import { routes } from '@/config/routes';
import { useTenantRecord } from '@/app/shared/ecommerce/tenant/use-tenant-record';
import { pickupAdminApi } from './api';
import BranchDrawer from './branch-drawer';
import {
  impactSentences,
  summarizeChecks,
  vendorImpact,
  vendorNotice,
  vendorTotals,
} from './branch-state';
import { describePickupError, isAbortError } from './errors';
import { formatAddress, formatHours } from './branch-form';
import { branchStateMeta } from './labels';
import { pickupRoutes } from './query';
import type { TenantPickupOverview } from './types';
import {
  Chip,
  ErrorPanel,
  PickupAdminGate,
  ReasonDialog,
  tdClass,
  thClass,
} from './ui';

export default function VendorPickupView({ tenantId }: { tenantId: string }) {
  return (
    <PickupAdminGate>
      {(token) => <VendorPickup token={token} tenantId={tenantId} />}
    </PickupAdminGate>
  );
}

function VendorPickup({
  token,
  tenantId,
}: {
  token: string;
  tenantId: string;
}) {
  const { tenant } = useTenantRecord(tenantId);
  const tenantName = tenant?.name || 'Vendor';
  const [overview, setOverview] = useState<TenantPickupOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openShopId, setOpenShopId] = useState<string | null>(null);
  const [switchTarget, setSwitchTarget] = useState<boolean | null>(null);
  const [search, setSearch] = useState('');
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    setLoading(true);
    setError(null);
    try {
      const data = await pickupAdminApi.overview(token, tenantId, ac.signal);
      if (!ac.signal.aborted) setOverview(data);
    } catch (err) {
      if (!isAbortError(err))
        setError(
          `Could not load pickup settings. Nothing has changed. ${describePickupError(err)}`
        );
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load]);

  const branches = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = overview?.branches ?? [];
    return term
      ? list.filter((b) =>
          `${b.name} ${formatAddress(b.address, '')}`
            .toLowerCase()
            .includes(term)
        )
      : list;
  }, [overview, search]);
  const openBranch =
    overview?.branches.find((b) => b.shopId === openShopId) ?? null;

  async function setVendor(enabled: boolean, reason: string) {
    let next: TenantPickupOverview;
    try {
      next = await pickupAdminApi.setVendor(token, tenantId, { enabled, reason });
    } catch (err) {
      throw new Error(describePickupError(err));
    }
    toast.success(
      enabled
        ? 'Vendor pickup on. No branch or variant was enabled.'
        : 'Vendor pickup off. Existing orders remain visible.'
    );
    setSwitchTarget(null);
    // The server returns the full overview; fall back to a reload if not.
    if (next && Array.isArray(next.branches) && next.vendor) setOverview(next);
    else await load();
  }

  const header = (
    <PageHeader
      title={`${tenantName} · Inspect & Pay at Pickup`}
      breadcrumb={[
        { href: routes.eCommerce.tenants, name: 'Tenants' },
        { href: routes.eCommerce.tenantDetails(tenantId), name: tenantName },
        { name: 'Pickup' },
      ]}
    >
      <Link href={pickupRoutes.audit(tenantId)} className="mt-3 inline-block">
        <Button variant="outline">View audit log</Button>
      </Link>
    </PageHeader>
  );

  if (loading && !overview)
    return (
      <div className="space-y-5">
        {header}
        <div
          className="h-40 animate-pulse rounded-xl bg-gray-100"
          aria-label="Loading pickup settings"
        />
      </div>
    );
  if (error && !overview)
    return (
      <div className="space-y-5">
        {header}
        <ErrorPanel message={error} onRetry={() => void load()} />
      </div>
    );
  if (!overview) return header;

  const totals = vendorTotals(overview);
  const notice = vendorNotice(overview);
  const enabled = overview.vendor.enabled;

  return (
    <div className="min-w-0 space-y-5">
      {header}
      {error && <ErrorPanel message={error} onRetry={() => void load()} />}
      <section
        className="space-y-4 rounded-xl border bg-white p-5"
        aria-labelledby="pickup-vendor-heading"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="pickup-vendor-heading"
              className="text-base font-semibold text-gray-900"
            >
              Inspect &amp; Pay at Pickup
            </h2>
            <p className="text-sm text-gray-600">
              {enabled
                ? 'Customers reserve online, inspect in a branch, and pay DrinksHarbour by QR or link.'
                : `Off for this vendor. Customers never see pickup for ${tenantName}.`}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <span>Vendor switch</span>
            <Switch
              checked={enabled}
              onChange={(e) => setSwitchTarget(e.target.checked)}
              aria-label="Vendor pickup switch"
            />
          </label>
        </div>
        <p
          className={`rounded-lg p-3 text-sm ${notice.tone === 'warning' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800'}`}
        >
          {notice.text}
        </p>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            [
              'Branches on',
              `${overview.vendor.enabledBranchCount} of ${overview.vendor.branchCount}`,
            ],
            ['Variants approved', String(totals.approved)],
            ['Eligible right now', String(totals.eligible)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-3" aria-labelledby="pickup-branches-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pickup-branches-heading" className="text-base font-semibold">
            Branches
          </h2>
          <input
            type="search"
            aria-label="Search branch"
            placeholder="Search branch"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-xs rounded-lg border px-3 py-2 text-sm"
          />
        </div>
        {overview.branches.length === 0 ? (
          <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">
            This vendor has no POS shops yet. Pickup needs at least one shop
            with POS and a linked warehouse.
          </p>
        ) : branches.length === 0 ? (
          <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">
            No branch matches &ldquo;{search}&rdquo;.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full min-w-[760px]">
              <thead className="bg-gray-50">
                <tr>
                  {[
                    'Branch',
                    'Address',
                    'Pickup hours',
                    'Checks',
                    'Variants',
                    'Open orders',
                    'State',
                    '',
                  ].map((h) => (
                    <th key={h} scope="col" className={thClass}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {branches.map((branch) => {
                  const summary = summarizeChecks(branch.checks);
                  return (
                    <tr key={branch.shopId} className="hover:bg-gray-50/60">
                      <td className={`${tdClass} font-medium text-gray-900`}>
                        {branch.name}
                      </td>
                      <td className={tdClass}>
                        {formatAddress(branch.address)}
                      </td>
                      <td className={tdClass}>
                        {formatHours(branch.hours)}
                      </td>
                      <td className={tdClass}>
                        {summary.passed}/{summary.total}
                        {summary.blockers[0] && (
                          <span className="block text-xs text-red-700">
                            {summary.blockers[0].label}
                          </span>
                        )}
                      </td>
                      <td className={tdClass}>
                        {branch.counts.approved} appr. ·{' '}
                        {branch.counts.eligible} elig.
                      </td>
                      <td className={tdClass}>
                        {branch.openOrders.unpaid} unpaid ·{' '}
                        {branch.openOrders.paid} paid
                      </td>
                      <td className={tdClass}>
                        <Chip meta={branchStateMeta(branch.state)} />
                      </td>
                      <td className={tdClass}>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setOpenShopId(branch.shopId)}
                          aria-label={`Open ${branch.name}`}
                        >
                          Open
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <BranchDrawer
        token={token}
        tenantId={tenantId}
        tenantName={tenantName}
        branch={openBranch}
        vendorEnabled={enabled}
        onClose={() => setOpenShopId(null)}
        onChanged={load}
      />

      <ReasonDialog
        open={switchTarget === true}
        title={`Turn on pickup for ${tenantName}?`}
        confirmLabel="Turn on"
        onCancel={() => setSwitchTarget(null)}
        onConfirm={(reason) => setVendor(true, reason)}
      >
        <p>
          No branch or variant will be enabled. Each branch and variant needs
          its own approval.
        </p>
      </ReasonDialog>
      <ReasonDialog
        open={switchTarget === false}
        tone="danger"
        title={`Turn off pickup for ${tenantName}?`}
        confirmLabel="Turn off pickup"
        onCancel={() => setSwitchTarget(null)}
        onConfirm={(reason) => setVendor(false, reason)}
      >
        <p>
          Stops new reservations at all branches. Existing orders remain
          visible.
        </p>
        {vendorImpact(overview).length === 0 ? (
          <p>No open reservations right now.</p>
        ) : (
          vendorImpact(overview).map((line) => (
            <div key={line.label}>
              <p className="font-medium">{line.label}</p>
              <ul className="list-disc pl-5">
                {impactSentences(line).map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ))
        )}
      </ReasonDialog>
    </div>
  );
}
