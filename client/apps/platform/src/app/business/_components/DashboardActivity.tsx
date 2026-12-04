import Link from 'next/link';
import { PiArrowRight, PiClipboardText, PiFileText, PiPackage, PiTruck, PiWallet } from 'react-icons/pi';
import { Notice, panel, quietButton } from './BusinessUI';
import { requestHref, requestsHref } from './business-api';
import { businessDate, businessLabel, naira, type ProcurementRequest } from './business-types';

type DeliveryRow = Pick<ProcurementRequest, '_id' | 'title' | 'status' | 'deliveryDate' | 'updatedAt'>;
export type DashboardDeliveryQueue = { total: number; items: DeliveryRow[] };

const textLink = 'inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#b20202] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]';
const rowLink = 'group flex min-h-14 min-w-0 items-center gap-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]';

export function PurchasingMetrics({ orgId, purchases, active, pendingQuotes, incoming }: {
  orgId: string; purchases: number; active?: number; pendingQuotes?: number; incoming?: number;
}) {
  const href = requestsHref(orgId);
  const metrics = [
    { label: 'Total purchases', value: naira.format(purchases), detail: 'Completed orders', Icon: PiWallet, target: '#business-order-heading' },
    { label: 'Active requests', value: active ?? '—', detail: 'View active requests', Icon: PiClipboardText, target: `${href}&stage=active` },
    { label: 'Pending quotes', value: pendingQuotes ?? '—', detail: 'Quotes awaiting review', Icon: PiFileText, target: pendingQuotes === undefined ? `${href}&stage=quotations` : '#business-action-heading' },
    { label: 'Incoming deliveries', value: incoming ?? '—', detail: 'Track deliveries', Icon: PiTruck, target: '#dashboard-deliveries' },
  ];
  return <ul aria-label="Purchasing summary" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
    {metrics.map(({ label, value, detail, Icon, target }) => <li key={label} className="min-w-0">
      <Link href={target} className="group flex h-full min-w-0 flex-col rounded-lg border border-zinc-200 bg-white p-3 hover:border-red-200 focus-visible:outline-2 focus-visible:outline-[#b20202] sm:p-4">
        <span className="flex items-center gap-2 text-xs font-semibold text-zinc-600 sm:text-sm">
          <Icon aria-hidden className="size-4 shrink-0 text-[#b20202]" />{label}
        </span>
        <span className="my-1.5 break-words text-xl font-bold tabular-nums text-zinc-950 sm:text-2xl">{value}</span>
        <span className="mt-auto flex items-center justify-between gap-1 text-xs text-zinc-600">
          {detail}<PiArrowRight aria-hidden className="size-3.5 shrink-0 text-[#b20202]" />
        </span>
      </Link>
    </li>)}
  </ul>;
}

export function DashboardDeliveries({ orgId, queue, fallback }: {
  orgId: string; queue?: DashboardDeliveryQueue; fallback: Record<string, number>;
}) {
  const statuses = ['ready_for_dispatch', 'out_for_delivery', 'partially_delivered'];
  const hasOlderCounts = statuses.some(status => Boolean(fallback[status]));
  const href = `${requestsHref(orgId)}&stage=deliveries`;
  return <section className={panel} aria-labelledby="dashboard-deliveries">
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <h2 id="dashboard-deliveries" tabIndex={-1} className="flex scroll-mt-32 items-center gap-2 text-lg font-semibold">
        <PiTruck aria-hidden className="size-5 shrink-0 text-[#b20202]" />Incoming deliveries
      </h2>
      <Link href={href} className={textLink}>View deliveries <PiArrowRight aria-hidden /></Link>
    </div>
    {queue?.items.length ? <ul className="divide-y divide-zinc-100">
      {queue.items.map(row => <li key={row._id}>
        <Link href={`${requestHref(orgId, row._id)}#request-progress`} className={rowLink}>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold group-hover:text-[#b20202]">{row.title || 'Untitled request'}</span>
            {row.deliveryDate && <span className="mt-1 block text-xs text-zinc-600">Requested for {businessDate(row.deliveryDate)}</span>}
          </span>
          <span className="max-w-[40%] rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700">{businessLabel(row.status)}</span>
          <PiArrowRight aria-hidden className="shrink-0 text-[#b20202]" />
        </Link>
      </li>)}
    </ul> : hasOlderCounts ? <ul className="divide-y divide-zinc-100">
      {statuses.filter(status => fallback[status]).map(status => <li key={status}>
        <Link className={rowLink} href={`${requestsHref(orgId)}&status=${status}`}><span className="flex-1 text-sm font-semibold">{businessLabel(status)}</span><span>{fallback[status]}</span></Link>
      </li>)}
    </ul> : <p className="mt-2 text-sm text-zinc-600">No deliveries in progress.</p>}
  </section>;
}

export function DashboardRecent({ orgId, rows, loading, error, retry }: {
  orgId: string; rows?: ProcurementRequest[]; loading: boolean; error?: string; retry: () => void;
}) {
  return <section className={panel} aria-labelledby="business-recent-heading">
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <h2 id="business-recent-heading" className="flex items-center gap-2 text-lg font-semibold"><PiClipboardText aria-hidden className="size-5 text-[#b20202]" />Recent requests</h2>
      <Link href={requestsHref(orgId)} className={textLink}>All requests <PiArrowRight aria-hidden /></Link>
    </div>
    {loading && <div role="status" className="mt-2 grid gap-2">
      <span className="sr-only">Loading recent requests…</span>
      {[0, 1, 2].map(index => <div aria-hidden key={index} className="h-12 rounded-md bg-zinc-100 motion-safe:animate-pulse" />)}
    </div>}
    {error && <div className="mt-3 space-y-2"><Notice error message={error} /><button type="button" className={quietButton} onClick={retry}>Retry recent requests</button></div>}
    {rows?.length === 0 && <p className="mt-2 text-sm text-zinc-600">Your latest drafts and requests will appear here.</p>}
    {!!rows?.length && <ul className="divide-y divide-zinc-100">
      {rows.map(row => <li key={row._id}>
        <Link href={requestHref(orgId, row._id)} className={rowLink}>
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-zinc-50 text-zinc-600"><PiPackage aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold group-hover:text-[#b20202]">{row.title || 'Untitled request'}</span>
            {row.updatedAt && <span className="mt-1 block text-xs text-zinc-600">Updated {businessDate(row.updatedAt)}</span>}
          </span>
          <span className="max-w-[40%] rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700">{businessLabel(row.status)}</span>
          <PiArrowRight aria-hidden className="shrink-0 text-[#b20202]" />
        </Link>
      </li>)}
    </ul>}
  </section>;
}
