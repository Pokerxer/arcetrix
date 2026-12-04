'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { PiClipboardText, PiMagnifyingGlass, PiPlus } from 'react-icons/pi';
import { BusinessHeading, BusinessLink, BusinessSelect, Notice, fieldClass, panel, quietButton } from './BusinessUI';
import { businessFetch, businessFetchResponse, createHref, dashboardPath, errorMessage, requestHref, requestPath, requestsHref } from './business-api';
import { businessLabel, writeRequests, type Organization, type ProcurementRequest } from './business-types';
import { useBusinessData } from './useBusinessData';
import RequestListRow, { requestStages } from './RequestListRow';

const statuses = [
  'draft', 'submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations',
  'quotation_being_prepared', 'quotation_sent', 'customer_reviewing', 'revision_requested',
  'quotation_rejected', 'quotation_accepted', 'awaiting_payment', 'partially_paid', 'payment_confirmed',
  'procurement_in_progress', 'ready_for_dispatch', 'out_for_delivery', 'partially_delivered',
  'delivered', 'completed', 'cancelled', 'expired',
];
const pageSize = 20;
const loadRequests = businessFetchResponse<ProcurementRequest[]>;

export default function BusinessRequests() {
  const router = useRouter();
  const query = useSearchParams();
  const orgId = query.get('organization');
  const accounts = useBusinessData<Organization[]>('/organizations');
  const org = orgId ? accounts.data?.find(account => account._id === orgId) : accounts.data?.[0];

  return <>
    <BusinessHeading title="Procurement requests" description="Find your requests, review a quote or start with a saved list."
      back={org ? dashboardPath(org._id) : '/business/dashboard'} />
    {accounts.loading && <p role="status">Loading organisations…</p>}
    {accounts.error && <div className="space-y-3"><Notice error message={accounts.error} /><button className={quietButton} onClick={accounts.reload}>Retry</button></div>}
    {accounts.data?.length === 0 && <section className={`${panel} space-y-4`}>
      <h2 className="text-xl font-semibold">Set up your business account</h2>
      <p>Register your organisation to save a beverage list and request a quote.</p>
      <BusinessLink href="/business/register">Register your business</BusinessLink>
    </section>}
    {orgId && accounts.data?.length && !org ? <Notice error message="Choose an organisation you belong to to see its requests." /> : null}
    {Boolean(accounts.data?.length) && <section className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
      <div className="w-full max-w-sm">
        <BusinessSelect label="Business organisation" value={org?._id || ''} onChange={event => router.replace(requestsHref(event.target.value))}>
          {!org && <option value="" disabled>Choose an organisation</option>}
          {accounts.data?.map(account => <option value={account._id} key={account._id}>{account.tradingName || account.registeredName}</option>)}
        </BusinessSelect>
      </div>
      {org && writeRequests(org) && <BusinessLink href={createHref(org._id)}><PiPlus aria-hidden /> New request</BusinessLink>}
    </section>}
    {org && <RequestRegister key={org._id} org={org} />}
  </>;
}

function RequestRegister({ org }: { org: Organization }) {
  const query = useSearchParams();
  const router = useRouter();
  const search = query.get('q')?.slice(0, 80) || '';
  const template = query.get('template') === 'true';
  const selected = query.get('status') || '';
  const stage = !template ? requestStages.find(([key]) => key === query.get('stage'))?.[0] || '' : '';
  const recurring = !template && query.get('recurring') === 'true';
  const status = !template && statuses.includes(selected) ? selected : '';
  const page = Math.min(1000, Math.max(1, Number.parseInt(query.get('page') || '1', 10) || 1));
  const params = new URLSearchParams({ page: String(page), limit: String(pageSize), status, q: search, template: String(template), ...(stage && !status && { stage }), ...(recurring && { recurring: 'true' }) });
  const list = useBusinessData(`${requestPath(org._id)}?${params}`, loadRequests);
  const [action, setAction] = useState<{ id: string; error?: string }>();
  const actionLock = useRef(false);
  const canWrite = writeRequests(org);
  const pagination = list.data?.pagination;
  const limit = pagination?.limit || pageSize;
  const last = Math.min(1000, Math.max(1, Math.ceil((pagination?.total || 0) / limit)));
  const filtered = Boolean(search || status || stage || recurring);

  function navigate(next: Record<string, string>) {
    const updated = new URLSearchParams(query.toString());
    updated.set('organization', org._id);
    for (const [name, value] of Object.entries(next)) {
      if (value) updated.set(name, value);
      else updated.delete(name);
    }
    router.replace(`/business/requests?${updated}`, { scroll: false });
  }

  async function changeDraft(request: ProcurementRequest, operation: 'duplicate' | 'delete') {
    if (actionLock.current) return;
    if (operation === 'delete' && !window.confirm(`Delete “${request.title || 'Untitled request'}”?`)) return;
    actionLock.current = true;
    setAction({ id: request._id });
    try {
      const path = requestPath(org._id, request._id);
      if (operation === 'delete') {
        await businessFetch(path, { method: 'DELETE' });
        if (page > 1 && list.data?.data.length === 1) navigate({ page: String(page - 1) });
        else list.reload();
      } else {
        const row = await businessFetch<ProcurementRequest>(`${path}/duplicate`, { method: 'POST' });
        router.push(requestHref(org._id, row._id));
      }
      setAction(undefined);
    } catch (cause) { setAction({ id: request._id, error: errorMessage(cause) }); }
    finally { actionLock.current = false; }
  }

  return <section className="rounded-xl border border-zinc-200 bg-white">
    <div className="p-4 sm:p-5">
      <div className="mb-5 flex flex-wrap gap-2 border-b border-neutral-200 pb-3" aria-label="Request views">
        {[{ name: 'Requests', value: false }, { name: 'Saved lists', value: true }].map(({ name, value }) =>
          <button key={name} type="button" aria-pressed={template === value} className={`${quietButton} aria-pressed:border-[#b20202] aria-pressed:bg-red-50`}
            onClick={() => navigate({ template: value ? 'true' : '', page: '', status: '', q: '', recurring: '', stage: '' })}>{name}</button>
        )}
      </div>
      {!template && <div className="mb-4 flex flex-wrap gap-2" aria-label="Quick status filters">
        {([['', 'All requests'], ...requestStages] as const).map(([key, label]) => <button key={key} type="button"
          aria-pressed={key === stage && !status}
          className="min-h-10 rounded-full border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 aria-pressed:border-red-200 aria-pressed:bg-red-50 aria-pressed:text-[#b20202] focus-visible:outline-2 focus-visible:outline-[#b20202]"
          onClick={() => navigate({ stage: key, status: '', page: '' })}>{label}</button>)}
      </div>}
      <form key={search} onSubmit={event => {
        event.preventDefault();
        navigate({ q: String(new FormData(event.currentTarget).get('q') || '').trim(), page: '' });
      }} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-52 text-sm font-semibold">Search by request or product
          <input name="q" type="search" maxLength={80} className={fieldClass} defaultValue={search} placeholder={template ? 'Search saved lists' : 'Search procurement requests'} />
        </label>
        <button type="submit" className={quietButton}><PiMagnifyingGlass aria-hidden /> Search</button>
        {!template && <BusinessSelect label="Status" value={status} onChange={event => navigate({ status: event.target.value, stage: '', page: '' })}>
          <option value="">All statuses</option>
          {statuses.map(value => <option key={value} value={value}>{businessLabel(value)}</option>)}
        </BusinessSelect>}
        {!template && <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={recurring} onChange={event => navigate({ recurring: event.target.checked ? 'true' : '', page: '' })} /> Recurring supply</label>}
        {filtered && <button type="button" className={quietButton} onClick={() => navigate({ q: '', status: '', page: '', recurring: '', stage: '' })}>Clear filters</button>}
      </form>
    </div>
    <div className="border-t border-zinc-200">
      {list.loading && <div className="space-y-3 p-4" role="status">
        <span className="sr-only">Loading {template ? 'saved lists' : 'procurement requests'}</span>
        {[0, 1, 2].map(row => <div key={row} aria-hidden className="h-16 rounded-md bg-zinc-100 motion-safe:animate-pulse" />)}
      </div>}
      {list.error && <div className="space-y-3 p-4"><Notice error message={list.error} /><button type="button" className={quietButton} onClick={list.reload}>Retry</button></div>}
      {action?.error && <div className="p-4"><Notice error message={action.error} /></div>}
      {list.data && (list.data.data.length ? <ul className="divide-y divide-zinc-100">
        {list.data.data.map(row => <RequestListRow key={row._id} row={row} organisationId={org._id} savedList={template}
          writable={canWrite} busy={Boolean(action && !action.error)} active={action?.id === row._id && !action.error}
          onChange={operation => void changeDraft(row, operation)} />)}
      </ul> : <div className="grid justify-items-start gap-3 rounded-lg bg-neutral-50 p-5">
        <PiClipboardText aria-hidden className="size-7 text-[#b20202]" />
        <h2 className="text-lg font-semibold">{filtered ? 'No results for these filters' : template ? 'No saved lists yet' : 'No procurement requests yet'}</h2>
        {!filtered && <p className="text-sm text-neutral-600">{template ? 'Save the items you order regularly as a reusable list in the request builder.' : 'Start with catalogue items, a custom request or an uploaded list.'}</p>}
        {!filtered && canWrite && <BusinessLink href={createHref(org._id)} tone="quiet">Start a request</BusinessLink>}
      </div>)}
    </div>
    {pagination && pagination.total > 0 && <nav aria-label="Request pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 p-4 text-sm sm:px-5">
      <span className="text-zinc-600">{list.data?.data.length ? `${(page - 1) * limit + 1}–${(page - 1) * limit + list.data.data.length} of ${pagination.total}` : `${pagination.total} total`}</span>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={quietButton} disabled={page <= 1} onClick={() => navigate({ page: String(Math.max(1, Math.min(page - 1, last))) })}>Previous</button>
        <span>Page {page}{page <= last ? ` of ${last}` : ''}</span>
        <button type="button" className={quietButton} disabled={page >= last} onClick={() => navigate({ page: String(page + 1) })}>Next</button>
      </div>
    </nav>}
  </section>;
}
