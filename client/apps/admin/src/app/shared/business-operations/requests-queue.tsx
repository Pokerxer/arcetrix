'use client';

import { useEffect, useRef, useState } from 'react';
import { PiArrowClockwise, PiPlusCircle } from 'react-icons/pi';
import { useBusinessResource } from './business-api';
import { queueEmpty, queueToolbar, QueueViewSwitch, type QueueView } from './queue-view';
import type { ProcurementRequest } from './records';
import RequestQueueFilters from './request-queue-filters';
import {
  readRequestQueueFilter,
  requestPageSize,
  requestQueueHref,
  requestQueueQuery,
  requestsPath,
  type RequestQueueFilter,
  type RequestQueueParams,
  type StageCounts,
} from './request-queue-logic';
import RequestQueueResults from './request-queue-results';
import WalkinOrderForm from './walkin-order-form';
import { buttonClass, Feedback, Heading, Pages, primary } from './ui';

export default function RequestsQueue({ initialStatus, initial }: { initialStatus?: string; initial?: RequestQueueParams }) {
  const [filter, setFilter] = useState(() => readRequestQueueFilter(initial ?? { status: initialStatus }));
  const [view, setView] = useState<QueueView>('list');
  const [walkinOpen, setWalkinOpen] = useState(false);
  const walkinButton = useRef<HTMLButtonElement>(null);
  const resultsStatus = useRef<HTMLParagraphElement>(null);
  const params = requestQueueQuery(filter);
  params.set('page', String(filter.page));
  params.set('limit', String(requestPageSize));
  const { data, busy, error, reload, refreshing, call } = useBusinessResource<ProcurementRequest[]>(`/admin/requests?${params}`);
  const total = data?.pagination?.total;
  const lastPage = data?.pagination ? Math.max(1, Math.ceil(data.pagination.total / data.pagination.limit)) : 1;
  const outsideResults = total !== undefined && filter.page > lastPage;
  const rows = data?.data ?? [];

  // The count scope excludes stage, exact status and page. Retain counts during
  // navigation within that scope only for the same authenticated API session.
  const countsKey = JSON.stringify([filter.q, filter.recurring]);
  const received = (data as { stageCounts?: StageCounts } | undefined)?.stageCounts;
  const [counts, setCounts] = useState<{ key: string; call: typeof call; value: StageCounts }>();
  useEffect(() => {
    if (received) setCounts({ key: countsKey, call, value: received });
  }, [received, countsKey, call]);
  const tabCounts = error ? undefined : received ?? (counts?.key === countsKey && counts.call === call ? counts.value : undefined);

  function update(next: RequestQueueFilter) {
    setFilter(next);
    if (window.location.pathname === requestsPath) {
      window.history.replaceState(null, '', requestQueueHref(next));
    }
  }

  function closeWalkin() {
    setWalkinOpen(false);
    walkinButton.current?.focus();
  }

  function changePage(page: number) {
    update({ ...filter, page });
    resultsStatus.current?.focus();
  }

  const filtered = Boolean(filter.q || filter.stage || filter.status || filter.recurring);
  const emptyMessage = filter.stage && !filter.q && !filter.recurring
    ? 'No requests in this stage.'
    : filtered ? 'No procurement requests match these filters.' : 'No procurement requests yet.';

  return <>
    <Heading title="Procurement requests" actions={<>
      <button type="button" ref={walkinButton} className={primary} onClick={() => setWalkinOpen(open => !open)} aria-expanded={walkinOpen} aria-controls="walkin-order-panel">
        <PiPlusCircle aria-hidden /> New walk-in order
      </button>
      <button type="button" className={buttonClass} disabled={busy || refreshing} onClick={reload}>
        <PiArrowClockwise aria-hidden className={refreshing ? 'animate-spin motion-reduce:animate-none' : undefined} /> {refreshing ? 'Refreshing…' : 'Refresh'}
      </button>
    </>} />
    <div id="walkin-order-panel">
      {walkinOpen && <WalkinOrderForm focusOnOpen onClose={closeWalkin} requestHref={id => requestQueueHref(filter, id)} />}
    </div>
    <RequestQueueFilters filter={filter} counts={tabCounts} change={update} clear={() => update(readRequestQueueFilter())} />
    <section aria-label="Request results">
      <div className={`${queueToolbar} items-center`}>
        <p ref={resultsStatus} role="status" tabIndex={-1} className="text-sm font-medium tabular-nums text-gray-700">
          {busy ? 'Loading requests…' : total === undefined ? '' : `${total} ${total === 1 ? 'request' : 'requests'}`}
        </p>
        <QueueViewSwitch view={view} change={setView} />
      </div>
      <Feedback error={error} retry={() => { reload(); resultsStatus.current?.focus(); }} />
      {!error && data && (outsideResults
        ? <div className={queueEmpty}>
          <p>This page is no longer available.</p>
          <button type="button" className={`mt-3 ${buttonClass}`} onClick={() => changePage(lastPage)}>Back to results</button>
        </div>
        : rows.length > 0
          ? <RequestQueueResults rows={rows} view={view} href={id => requestQueueHref(filter, id)} />
          : <p className={queueEmpty}>{emptyMessage}</p>)}
      {!outsideResults && <Pages pagination={data?.pagination} change={changePage} />}
    </section>
  </>;
}
