'use client';

import Link from 'next/link';
import {
  ArrowRight, Building2, ClipboardList, FileText, PackageCheck,
  RefreshCw, Search, Settings2, Truck, Warehouse,
} from 'lucide-react';
import { routes } from '@/config/routes';
import { useBusinessResource } from './business-api';
import type { ProcurementRequest } from './records';
import { buttonClass, date, Feedback, Heading, money, primary } from './ui';

const base = routes.businessOperations;
const surface = 'min-w-0 rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-50';
const linkFocus = 'focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand dark:focus-visible:outline-brand-dark';
const textLink = `inline-flex min-h-10 items-center gap-2 rounded-md text-sm font-semibold text-brand hover:underline dark:text-brand-dark ${linkFocus}`;

const queues = [
  { label: 'Applications awaiting verification', path: 'accounts', status: 'pending_verification', Icon: Building2 },
  { label: 'Requests awaiting review', path: 'requests', status: 'submitted', Icon: ClipboardList },
  { label: 'Requests in sourcing', path: 'requests', status: 'sourcing_in_progress', Icon: Search },
  { label: 'Ready for dispatch', path: 'requests', status: 'ready_for_dispatch', Icon: Truck },
] as const;

const tools = [
  { path: 'accounts', label: 'Business accounts', Icon: Building2 },
  { path: 'requests', label: 'Procurement requests', Icon: ClipboardList },
  { path: 'quotations', label: 'Quotations', Icon: FileText },
  { path: 'orders', label: 'Business orders', Icon: PackageCheck },
  { path: 'suppliers', label: 'Supplier directory', Icon: Warehouse },
  { path: 'memberships', label: 'Membership settings', Icon: Settings2 },
] as const;

type OverviewData = {
  requestCounts: Record<string, number>;
  orders: { active: number; completed: number; totalPurchases: number };
};

export default function Overview() {
  const overview = useBusinessResource<OverviewData>('/admin/overview');
  const accounts = useBusinessResource<unknown[]>('/admin/organizations?status=pending_verification&limit=1');
  const submissions = useBusinessResource<ProcurementRequest[]>('/admin/requests?status=submitted&limit=4');
  const result = overview.data?.data;
  const pending = accounts.data?.pagination?.total;
  const recent = submissions.data?.data;
  const queueError = overview.error || accounts.error;
  const loading = overview.busy || accounts.busy || submissions.busy;
  const reviewHref = `${base}/requests?status=submitted`;

  function refreshQueues() {
    overview.reload();
    accounts.reload();
  }

  return <div className="space-y-6">
    <Heading title="Business operations" actions={<>
      <button type="button" className={buttonClass} disabled={loading} onClick={() => { refreshQueues(); submissions.reload(); }}>
        <RefreshCw className="size-4" aria-hidden /> Refresh
      </button>
      <Link href={reviewHref} className={primary}>Open review queue <ArrowRight className="size-4" aria-hidden /></Link>
    </>}>Review applications, source requests and track orders.</Heading>
    <section aria-labelledby="operations-work-heading">
      <h2 id="operations-work-heading" className="sr-only">Work queues</h2>
      <Feedback error={queueError} retry={refreshQueues} />
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {queues.map(({ label, path, status, Icon }) => {
          const count = path === 'accounts' ? pending : result && (result.requestCounts[status] ?? 0);
          const busy = path === 'accounts' ? accounts.busy : overview.busy;
          return <li key={status} className="min-w-0">
            <Link href={`${base}/${path}?status=${status}`} className={`${surface} block h-full p-3 hover:border-brand/40 hover:shadow-sm sm:p-4 ${linkFocus}`}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-brand dark:bg-brand-lighter dark:text-brand-dark"><Icon className="size-4" aria-hidden /></span>
                <ArrowRight className="size-4 shrink-0 text-brand dark:text-brand-dark" aria-hidden />
              </div>
              <p className="text-xs font-medium text-gray-600">{label}</p>
              <p aria-label={count === undefined ? (busy ? 'Loading count' : 'Count unavailable') : `${count} records`}
                className="mt-0.5 text-2xl font-bold tabular-nums text-gray-900">{count ?? (busy ? '…' : '—')}</p>
            </Link>
          </li>;
        })}
      </ul>
    </section>
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <section className={`${surface} p-4 sm:p-5`} aria-labelledby="operations-orders-heading">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="operations-orders-heading" className="text-lg font-semibold text-gray-900">Order performance</h2>
          <Link href={`${base}/orders`} className={textLink}>View orders <ArrowRight className="size-4" aria-hidden /></Link>
        </div>
        {overview.busy && <p role="status" className="py-4 text-sm text-gray-600">Loading order totals…</p>}
        {overview.error && <p className="py-4 text-sm text-gray-600">Order totals are unavailable.</p>}
        {result && <dl>
          <div className="my-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-100 sm:p-4">
            <dt className="text-sm text-gray-600">Net completed purchases</dt>
            <dd className="mt-1 break-words text-2xl font-semibold tabular-nums tracking-tight text-gray-900">{money(result.orders.totalPurchases)}</dd>
          </div>
          <div className="grid grid-cols-2 divide-x divide-gray-200 dark:divide-gray-800">
            <div className="px-3 py-2"><dt className="text-sm text-gray-600">Active orders</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{result.orders.active}</dd></div>
            <div className="px-3 py-2"><dt className="text-sm text-gray-600">Completed orders</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{result.orders.completed}</dd></div>
          </div>
        </dl>}
      </section>
      <section className={`${surface} overflow-hidden`} aria-labelledby="operations-submitted-heading">
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-gray-100 px-4 py-2 dark:border-gray-800 sm:px-5">
          <h2 id="operations-submitted-heading" className="text-lg font-semibold text-gray-900">Latest submissions</h2>
          <Link href={reviewHref} className={textLink}>View all awaiting review <ArrowRight className="size-4" aria-hidden /></Link>
        </div>
        {(submissions.busy || submissions.error) && <div className="px-4 pt-2 sm:px-5"><Feedback busy={submissions.busy} error={submissions.error} retry={submissions.reload} /></div>}
        {recent?.length === 0 && <p className="px-4 py-5 text-sm text-gray-600 sm:px-5">No submitted requests awaiting review.</p>}
        {!!recent?.length && <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {recent.map(row => <li key={row._id}>
            <Link href={`${base}/requests/${encodeURIComponent(row._id)}`} className={`group flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-100 sm:px-5 ${linkFocus}`}>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold text-gray-900 group-hover:text-brand dark:group-hover:text-brand-dark">{row.title || 'Untitled request'}</span>
                {typeof row.organization === 'object' && row.organization?.registeredName && <span className="mt-1 block break-words text-xs text-gray-600">{row.organization.registeredName}</span>}
              </span>
              {row.createdAt && <time dateTime={row.createdAt} className="shrink-0 text-xs text-gray-600">{date(row.createdAt)}</time>}
              <ArrowRight className="size-4 shrink-0 text-gray-400 group-hover:text-brand dark:group-hover:text-brand-dark" aria-hidden />
            </Link>
          </li>)}
        </ul>}
      </section>
    </div>
    <nav aria-labelledby="operations-tools-heading">
      <h2 id="operations-tools-heading" className="mb-3 text-lg font-semibold text-gray-900">Workspace tools</h2>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map(({ path, label, Icon }) => <li key={path} className={surface}>
          <Link href={`${base}/${path}`} className={`group flex min-h-12 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 hover:text-brand dark:hover:text-brand-dark dark:hover:bg-gray-100 ${linkFocus}`}>
            <Icon className="size-4 shrink-0 text-brand dark:text-brand-dark" aria-hidden /><span className="min-w-0 flex-1">{label}</span>
            <ArrowRight className="size-4 shrink-0 text-gray-400 group-hover:text-brand dark:group-hover:text-brand-dark" aria-hidden />
          </Link>
        </li>)}
      </ul>
    </nav>
  </div>;
}
