'use client';

import Link from 'next/link';
import { ArrowRight, Building2, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { routes } from '@/config/routes';
import { useBusinessResource } from './business-api';
import { accountStatuses, type Organization } from './records';
import { QueueCard, queueFilters, queueGrid, queueTab, QueueViewSwitch, type QueueView } from './queue-view';
import { buttonClass, date, Feedback, Field, Heading, inputClass, label, Pages, primary, Status } from './ui';

const base = `${routes.businessOperations}/accounts`;
const pageSize = 25;
const statuses = [
  ['', 'All accounts'],
  ['pending_verification', 'Awaiting verification'],
  ['under_review', 'Under review'],
  ['additional_information_required', 'Needs information'],
  ['approved', 'Approved'],
] as const;

const sortOptions = { recent: 'Recently updated', oldest: 'Oldest created', name: 'Registered name' } as const;
type Sort = keyof typeof sortOptions;
type Filter = { q: string; status: string; sort: Sort; page: number };
type InitialFilters = Partial<Record<keyof Filter, string | string[]>>;
const surface = 'min-w-0 rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-50';
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:focus-visible:outline-brand-dark';

function initialFilter(values: InitialFilters, initialStatus?: string): Filter {
  const { q, sort, page } = values;
  const status = values.status ?? initialStatus;
  const pageNumber = typeof page === 'string' && /^\d+$/.test(page) ? Number(page) : 1;
  return {
    q: typeof q === 'string' ? q.trim().slice(0, 120) : '',
    status: typeof status === 'string' && accountStatuses.includes(status) ? status : '',
    sort: sort === 'oldest' || sort === 'name' ? sort : 'recent',
    page: Math.min(10000, Math.max(1, pageNumber)),
  };
}

export default function AccountsQueue({ initialStatus, initial = {} }: { initialStatus?: string; initial?: InitialFilters }) {
  const [filter, setFilter] = useState(() => initialFilter(initial, initialStatus));
  const [search, setSearch] = useState(filter.q);
  const [view, setView] = useState<QueueView>('list');
  const parameters = new URLSearchParams({ limit: String(pageSize), page: String(filter.page), q: filter.q, status: filter.status, sort: filter.sort });
  const { data, busy, error, reload } = useBusinessResource<Organization[]>(`/admin/organizations?${parameters}`);
  const total = data?.pagination?.total;
  const lastPage = total === undefined ? undefined : Math.max(1, Math.ceil(total / pageSize));
  const outsideResults = lastPage !== undefined && filter.page > lastPage;
  const filtered = Boolean(filter.status || filter.q || filter.sort !== 'recent');

  function update(next: Filter) {
    setFilter(next);
    if (window.location.pathname !== base) return;
    const query = new URLSearchParams();
    if (next.q) query.set('q', next.q);
    if (next.status) query.set('status', next.status);
    if (next.sort !== 'recent') query.set('sort', next.sort);
    if (next.page > 1) query.set('page', String(next.page));
    window.history.replaceState(null, '', query.size ? `${base}?${query}` : base);
  }

  function clear() {
    setSearch('');
    update(initialFilter({}));
  }

  return <>
    <Heading title="Business accounts" actions={<button type="button" className={buttonClass} disabled={busy} onClick={reload}><RefreshCw className="size-4" aria-hidden /> Refresh</button>}>
      Verify applications and manage business memberships.
    </Heading>
    <div className="mb-4 flex overflow-x-auto border-b border-gray-200 dark:border-gray-800" role="group" aria-label="Account status shortcuts">
      {statuses.map(([value, caption]) => <button key={value} type="button" aria-pressed={filter.status === value}
        onClick={() => update({ ...filter, status: value, page: 1 })} className={queueTab}>{caption}</button>)}
    </div>
    <div className={queueFilters}>
      <form className="grid min-w-0 flex-1 basis-full gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]" onSubmit={event => {
        event.preventDefault();
        update({ ...filter, q: search.trim(), page: 1 });
      }}>
        <div className="flex min-w-0 items-end gap-2">
          <div className="min-w-0 flex-1"><Field label="Search accounts">
            <input type="search" maxLength={120} value={search} onChange={event => setSearch(event.target.value)}
              className={inputClass} placeholder="Business, contact, CAC or location" />
          </Field></div>
          <button type="submit" className={`${primary} shrink-0`}>
            <Search className="size-4" aria-hidden /> Search
          </button>
        </div>
        <Field label="Status">
          <select className={inputClass} value={filter.status} onChange={event => update({ ...filter, status: event.target.value, page: 1 })}>
            <option value="">All statuses</option>
            {accountStatuses.map(status => <option key={status} value={status}>{label(status)}</option>)}
          </select>
        </Field>
        <Field label="Sort by">
          <select className={inputClass} value={filter.sort} onChange={event => update({ ...filter, sort: event.target.value as Sort, page: 1 })}>
            {Object.entries(sortOptions).map(([value, caption]) => <option key={value} value={value}>{caption}</option>)}
          </select>
        </Field>
      </form>
    </div>
    <section className={`${view === 'list' || !data?.data.length ? surface : ''} overflow-hidden`} aria-labelledby="accounts-results">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-2 dark:border-gray-800 sm:px-5">
        <h2 id="accounts-results" className="font-semibold text-gray-900">Account directory</h2>
        <div className="flex flex-wrap items-center gap-x-3">
          {total !== undefined && <span role="status" className="text-sm tabular-nums text-gray-600">{total} {total === 1 ? 'account' : 'accounts'}</span>}
          {(filtered || search) && <button type="button" onClick={clear} className={`min-h-10 text-sm font-semibold text-brand hover:underline dark:text-brand-dark ${focus}`}>Clear filters</button>}
        </div>
        <QueueViewSwitch view={view} change={setView} />
      </div>
      {(busy || error) && <div className="px-4 pt-2 sm:px-5"><Feedback busy={busy} error={error} retry={reload} /></div>}
      {data && !data.data.length && <p className="px-4 py-6 text-sm text-gray-600 sm:px-5">
        {outsideResults ? 'This page is no longer available for these filters.' : filtered ? 'No accounts match these filters.' : 'No business accounts have been created yet.'}
      </p>}
      {!!data?.data.length && (view === 'grid'
        ? <ul className={`mt-3 ${queueGrid}`}>
          {data.data.map(row => <QueueCard key={row._id} title={row.registeredName} href={accountHref(row)} status={row.status}
            subtitle={[row.city, row.state].filter(Boolean).join(', ')}
            fields={[
              ['Contact', row.contactName || '—'], ['Email', row.email || '—'],
              ['Membership', label(row.tier)], ['Created', date(row.createdAt)],
            ]} />)}
        </ul>
        : <>
          <div aria-hidden className="hidden grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_minmax(9rem,.85fr)_auto] items-center gap-x-3 border-b border-gray-100 bg-gray-50 px-5 py-2.5 text-xs font-semibold text-gray-600 dark:border-gray-800 dark:bg-gray-100 xl:grid">
            <span className="size-10" /><span>Business</span><span>Contact</span><span>Status and membership</span><span className="size-4" />
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.data.map(row => <AccountRow key={row._id} row={row} />)}
          </ul>
        </>)}
      {data && <div className="px-4 pb-3 sm:px-5">
        {outsideResults
          ? <button type="button" className={buttonClass} onClick={() => update({ ...filter, page: lastPage ?? 1 })}>Back to results</button>
          : <Pages pagination={data.pagination} change={page => update({ ...filter, page })} />}
      </div>}
    </section>
  </>;
}

const accountHref = (row: Organization) => `${base}/${encodeURIComponent(row._id)}`;

function AccountRow({ row }: { row: Organization }) {
  const location = [row.city, row.state].filter(Boolean).join(', ');
  return <li>
    <Link href={accountHref(row)}
      className={`group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-100 sm:px-5 xl:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_minmax(9rem,.85fr)_auto] xl:items-center ${focus} focus-visible:outline-offset-[-2px]`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand dark:bg-brand-lighter dark:text-brand-dark"><Building2 className="size-5" aria-hidden /></span>
      <span className="min-w-0">
        <span className="block break-words text-sm font-semibold text-gray-900 group-hover:text-brand dark:group-hover:text-brand-dark">{row.registeredName}</span>
        {row.tradingName && row.tradingName !== row.registeredName && <span className="mt-0.5 block break-words text-xs text-gray-600">Trading as {row.tradingName}</span>}
        {location && <span className="mt-0.5 block break-words text-xs text-gray-600">{location}</span>}
      </span>
      <span className="col-start-2 row-start-3 min-w-0 break-words text-xs text-gray-600 xl:col-start-3 xl:row-start-1">
        {row.contactName && <span className="block font-medium text-gray-800">{row.contactName}</span>}
        {row.email && <span className="mt-0.5 block">{row.email}</span>}
      </span>
      <span className="col-start-2 row-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 xl:col-start-4 xl:row-start-1">
        <Status value={row.status} />
        <span className="text-xs text-gray-600">{label(row.tier)}</span>
        {row.createdAt && <span className="text-xs text-gray-600">Created {date(row.createdAt)}</span>}
      </span>
      <ArrowRight aria-hidden className="col-start-3 row-start-1 mt-2 size-4 shrink-0 text-brand xl:col-start-5 xl:mt-0 dark:text-brand-dark" />
    </Link>
  </li>;
}
