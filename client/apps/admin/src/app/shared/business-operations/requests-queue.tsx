'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PiArrowClockwise, PiFunnel, PiMagnifyingGlass, PiPlusCircle, PiWarningCircle } from 'react-icons/pi';
import { routes } from '@/config/routes';
import { useBusinessResource } from './business-api';
import { requestStatuses, type ProcurementRequest } from './records';
import { QueueCard, queueEmpty, queueFilters, queueGrid, queueLink, queueTab, queueToolbar, QueueViewSwitch, type QueueView } from './queue-view';
import { isDeliveryOverdue, productLineCount, requestStageTabs, stageCount, type StageCounts } from './request-queue-logic';
import WalkinOrderForm from './walkin-order-form';
import { buttonClass, cell, date, Feedback, Field, Heading, inputClass, label, Pages, primary, Status, Table } from './ui';

const base = `${routes.businessOperations}/requests`;
const pageSize = 25;
type Filter = { q: string; status: string; stage: string; recurring: boolean; page: number };
type Initial = Partial<Record<keyof Filter, string | string[]>>;

function initialFilter({ q, status, stage, recurring, page }: Initial): Filter {
  const validStatus = typeof status === 'string' && requestStatuses.includes(status) ? status : '';
  const pageNumber = typeof page === 'string' && /^\d+$/.test(page) ? Number(page) : 1;
  return {
    q: typeof q === 'string' ? q.trim().slice(0, 80) : '',
    status: validStatus,
    stage: !validStatus && requestStageTabs.some(([key]) => key === stage) ? String(stage) : '',
    recurring: recurring === 'true',
    page: Math.min(1000, Math.max(1, pageNumber)),
  };
}

const title = (row: ProcurementRequest) => row.title || 'Untitled request';
const href = (row: ProcurementRequest) => `${base}/${encodeURIComponent(row._id)}`;
const organization = (row: ProcurementRequest) => typeof row.organization === 'object' ? row.organization?.registeredName : undefined;

function Delivery({ row }: { row: ProcurementRequest }) {
  return <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
    <span>{date(row.deliveryDate)}</span>
    {isDeliveryOverdue(row) && <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 dark:bg-rose-950 dark:text-rose-200">
      <PiWarningCircle aria-hidden /> Overdue
    </span>}
  </span>;
}

export default function RequestsQueue({ initialStatus, initial }: { initialStatus?: string; initial?: Initial }) {
  const [walkinOpen, setWalkinOpen] = useState(false);
  const [filter, setFilter] = useState(() => initialFilter(initial ?? { status: initialStatus }));
  const [search, setSearch] = useState(filter.q);
  const [view, setView] = useState<QueueView>('list');
  const params = new URLSearchParams({ page: String(filter.page), limit: String(pageSize) });
  if (filter.q) params.set('q', filter.q);
  if (filter.status) params.set('status', filter.status);
  if (filter.stage) params.set('stage', filter.stage);
  if (filter.recurring) params.set('recurring', 'true');
  const { data, busy, error, reload, refreshing } = useBusinessResource<ProcurementRequest[]>(`/admin/requests?${params}`);
  const total = data?.pagination?.total;
  const lastPage = total === undefined ? undefined : Math.max(1, Math.ceil(total / pageSize));

  // Stage counts depend only on the search and recurring filter, so they stay
  // on the tabs while another stage of the same search loads.
  const countsKey = `${filter.q}|${filter.recurring}`;
  const [counts, setCounts] = useState<{ key: string; value: StageCounts }>();
  const received = (data as { stageCounts?: StageCounts } | undefined)?.stageCounts;
  useEffect(() => {
    if (received) setCounts({ key: countsKey, value: received });
  }, [received, countsKey]);
  const tabCounts = counts?.key === countsKey ? counts.value : undefined;

  function update(next: Filter) {
    setFilter(next);
    if (window.location.pathname !== base) return;
    const query = new URLSearchParams();
    if (next.q) query.set('q', next.q);
    if (next.status) query.set('status', next.status);
    if (next.stage) query.set('stage', next.stage);
    if (next.recurring) query.set('recurring', 'true');
    if (next.page > 1) query.set('page', String(next.page));
    window.history.replaceState(null, '', query.size ? `${base}?${query}` : base);
  }

  const filtered = !!(filter.q || filter.stage || filter.status || filter.recurring);

  return <>
    <Heading title="Procurement requests" actions={<>
      <button type="button" className={primary} onClick={() => setWalkinOpen(open => !open)} aria-expanded={walkinOpen} aria-controls="walkin-order-form">
        <PiPlusCircle aria-hidden /> New walk-in order
      </button>
      <button type="button" className={buttonClass} disabled={busy || refreshing} onClick={reload}>
        <PiArrowClockwise aria-hidden className={refreshing ? 'animate-spin motion-reduce:animate-none' : undefined} /> {refreshing ? 'Refreshing…' : 'Refresh'}
      </button>
    </>}>Review incoming requests and follow sourcing, quotes, payment and delivery.</Heading>
    {walkinOpen && <WalkinOrderForm id="walkin-order-form" onClose={() => setWalkinOpen(false)} />}
    <div className="mb-4 flex overflow-x-auto border-b border-gray-200 dark:border-gray-800" role="group" aria-label="Request stage">
      {requestStageTabs.map(([value, caption]) => {
        const count = stageCount(tabCounts, value);
        return <button key={value} type="button" className={queueTab} aria-pressed={!filter.status && value === filter.stage}
          onClick={() => update({ ...filter, status: '', stage: value, page: 1 })}>
          {caption}
          {count !== undefined && <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-gray-700 dark:bg-gray-200" aria-label={`${count} ${count === 1 ? 'request' : 'requests'}`}>{count}</span>}
        </button>;
      })}
    </div>
    <form className={queueFilters} role="search" onSubmit={event => {
      event.preventDefault();
      update({ ...filter, q: search.trim(), page: 1 });
    }}>
      <div className="min-w-0 flex-1 basis-48"><Field label="Search requests">
        <input className={inputClass} type="search" value={search} maxLength={80} placeholder="Request, product or business name"
          onChange={event => setSearch(event.target.value)} />
      </Field></div>
      <button className={primary} type="submit"><PiMagnifyingGlass aria-hidden /> Search</button>
      <Field label="Status">
        <select className={inputClass} value={filter.status} onChange={event => update({ ...filter, status: event.target.value, stage: '', page: 1 })}>
          <option value="">All statuses</option>
          {requestStatuses.map(status => <option value={status} key={status}>{label(status)}</option>)}
        </select>
      </Field>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={filter.recurring} onChange={event => update({ ...filter, recurring: event.target.checked, page: 1 })} />
        Recurring supply only
      </label>
    </form>
    <div className={queueToolbar}>
      {total !== undefined && <span role="status" className="text-sm tabular-nums text-gray-600">{total} {total === 1 ? 'request' : 'requests'}</span>}
      {(filtered || search) && <button type="button" className={`inline-flex min-h-10 items-center gap-1.5 text-sm ${queueLink}`}
        onClick={() => { setSearch(''); update(initialFilter({})); }}><PiFunnel aria-hidden /> Clear filters</button>}
      <QueueViewSwitch view={view} change={setView} />
    </div>
    <Feedback busy={busy} error={error} retry={reload} />
    {data && (data.data.length ? view === 'grid'
      ? <ul className={queueGrid}>{data.data.map(row => <QueueCard key={row._id} title={title(row)} href={href(row)} status={row.status}
        subtitle={organization(row)} fields={[
          ['Products', productLineCount(row)], ['Requested delivery', <Delivery key="delivery" row={row} />],
          ['Last updated', date(row.updatedAt ?? row.createdAt)], ['Created', date(row.createdAt)],
          ...(row.recurrence ? [['Recurring supply', label(row.recurrence.frequency)] as [string, string]] : []),
        ]} />)}</ul>
      : <Table headers={['Request', 'Business', 'Status', 'Products', 'Requested delivery', 'Last updated']}>
        {data.data.map(row => <tr key={row._id}>
          <td className={cell}><Link className={queueLink} href={href(row)}>{title(row)}</Link>
            <p className="mt-1 text-xs text-gray-600">Created {date(row.createdAt)}{row.recurrence && ` · ${label(row.recurrence.frequency)} supply`}</p></td>
          <td className={cell}>{organization(row) || '—'}</td>
          <td className={cell}><Status value={row.status} /></td>
          <td className={`${cell} tabular-nums`}>{productLineCount(row)}</td>
          <td className={`${cell} whitespace-nowrap`}><Delivery row={row} /></td>
          <td className={`${cell} whitespace-nowrap`}>{date(row.updatedAt ?? row.createdAt)}</td>
        </tr>)}
      </Table>
      : <div className={queueEmpty}>
        <p>{filtered ? 'No procurement requests match these filters.' : 'No procurement requests yet.'}</p>
        {filtered && <button type="button" className={`mt-2 ${queueLink}`} onClick={() => { setSearch(''); update(initialFilter({})); }}>Show all requests</button>}
      </div>
    )}
    {lastPage !== undefined && filter.page > lastPage
      ? <button type="button" className={`mt-3 ${buttonClass}`} onClick={() => update({ ...filter, page: lastPage })}>Back to results</button>
      : <Pages pagination={data?.pagination} change={page => update({ ...filter, page })} />}
  </>;
}
