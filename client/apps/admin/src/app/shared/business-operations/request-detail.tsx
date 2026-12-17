'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  PiArrowClockwise,
  PiArrowLeft,
  PiCheckCircle,
  PiListChecks,
  PiPaperPlaneTilt,
  PiDownloadSimple,
  PiPrinter,
} from 'react-icons/pi';
import { routes } from '@/config/routes';
import { useBusinessResource } from './business-api';
import { businessRequestDocument } from './business-request-document';
import {
  openBusinessQuotation,
  printBusinessDocument,
  downloadBusinessQuotation,
} from './business-quote-document';
import AddProductLines from './add-product-lines';
import { Attachments, DataList, History } from './details';
import { queueLink } from './queue-view';
import QuoteComposer from './quote-composer';
import StaffListUpload from './staff-list-upload';
import { QuoteHistory } from './quote-history';
import type { Quote } from './quote-types';
import { isProductItem, type ProcurementRequest } from './records';
import RequestHeader, { RequestStatusForm } from './request-header';
import { requestsPath } from './request-queue-logic';
import RequestStepper, { defaultRequestTab } from './request-stepper';
import RequestTabs, {
  requestTabFromHash,
  requestTabHash,
  type RequestTab,
} from './request-tabs';
import RequestTranscription from './request-transcription';
import styles from './request-detail.module.css';
import type { SourcingWorkspaceData } from './sourcing-types';
import SourcingWorkspace from './sourcing-workspace';
import {
  buttonClass,
  cell,
  date,
  Feedback,
  money,
  nameCase,
  panel,
  primary,
  Table,
} from './ui';

const base = routes.businessOperations;
const sectionTabs: RequestTab[] = [
  'products',
  'sourcing',
  'quotations',
  'history',
];

export default function RequestDetail({ id, queueHref = requestsPath }: { id: string; queueHref?: string }) {
  const path = `/admin/requests/${encodeURIComponent(id)}`;
  const request = useBusinessResource<ProcurementRequest>(path, {
    retainOnError: true,
  });
  const sourcing = useBusinessResource<SourcingWorkspaceData>(
    `${path}/sourcing`,
    { retainOnError: true }
  );
  const quotes = useBusinessResource<Quote[]>(`${path}/quotes`);
  const row = request.data?.data;
  const [notice, setNotice] = useState<{ requestId: string; text: string }>();
  const [statusOpen, setStatusOpen] = useState(false);
  const [tab, setTab] = useState<RequestTab>('products');
  const [visited, setVisited] = useState<Partial<Record<RequestTab, boolean>>>({
    products: true,
  });

  // Tabs follow the URL: section hashes select tabs directly, quote deep
  // links (#business-<id>) open Quotations with the quote card revealed.
  useEffect(() => {
    function sync() {
      const next = requestTabFromHash(window.location.hash.slice(1));
      if (next) {
        setTab(next);
        setVisited((previous) => ({ ...previous, [next]: true }));
      }
    }
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  // The first load opens the tab that matches the workflow stage.
  const requestId = row?._id;
  useEffect(() => {
    if (!row) return;
    setTab((previous) =>
      previous === 'products' && !window.location.hash
        ? defaultRequestTab(row.status)
        : previous
    );
  }, [requestId]); // eslint-disable-line react-hooks/exhaustive-deps -- run once per request

  function selectTab(next: RequestTab) {
    setTab(next);
    setVisited((previous) => ({ ...previous, [next]: true }));
    if (window.location.hash !== requestTabHash[next]) {
      window.history.replaceState(null, '', requestTabHash[next]);
    }
  }

  const sourcingItems = sourcing.data?.data.items;
  const reviewed = sourcingItems?.filter((line) =>
    ['available', 'partial', 'unavailable'].includes(
      line.sourcing?.status || ''
    )
  ).length;
  const refreshing =
    request.refreshing || sourcing.refreshing || quotes.refreshing;
  const loading = request.busy || sourcing.busy || quotes.busy;
  const reloadCommerce = () => {
    request.reload();
    quotes.reload();
  };
  const reloadAll = () => {
    reloadCommerce();
    sourcing.reload();
  };
  const recordSuccess = (text: string) => {
    setNotice({ requestId: id, text });
    reloadAll();
  };
  const back = (
    <Link
      href={queueHref}
      className={`mb-4 inline-flex min-h-9 items-center gap-1.5 text-sm ${queueLink}`}
    >
      <PiArrowLeft className="size-4" aria-hidden /> Procurement requests
    </Link>
  );

  if (!row)
    return (
      <>
        {back}
        {request.error ? (
          <Feedback error={request.error} retry={request.reload} />
        ) : (
          request.busy && (
            <div role="status" className="space-y-4">
              <span className="sr-only">Loading request…</span>
              <div
                aria-hidden
                className="h-20 rounded-xl border border-gray-200 bg-white motion-safe:animate-pulse dark:border-gray-800 dark:bg-gray-50"
              />
              <div
                aria-hidden
                className="h-64 rounded-xl border border-gray-200 bg-white motion-safe:animate-pulse dark:border-gray-800 dark:bg-gray-50"
              />
            </div>
          )
        )}
      </>
    );

  const organization = typeof row.organization === 'object' && row.organization;
  const organizationLink = organization ? (
    <Link
      href={`${base}/accounts/${encodeURIComponent(organization._id)}`}
      className={queueLink}
    >
      {organization.registeredName}
    </Link>
  ) : (
    '—'
  );
  const productLines = row.items.filter(isProductItem).length;
  const canTranscribe =
    !row.items.length &&
    !!row.attachments?.length &&
    ['submitted', 'under_review', 'sourcing_in_progress'].includes(row.status);
  // Scan & match is available while the request can still receive lines.
  const editableForScan =
    !row.acceptedQuote &&
    [
      'submitted',
      'under_review',
      'sourcing_in_progress',
      'awaiting_supplier_quotations',
      'quotation_being_prepared',
      'revision_requested',
    ].includes(row.status);
  const statusOptions = row.allowedStatuses ?? [];
  // Newest issued quotation, whatever its status, for the header print button.
  const latestQuote = quotes.data?.data.reduce<Quote | undefined>(
    (latest, quote) =>
      !latest || new Date(quote.createdAt) > new Date(latest.createdAt)
        ? quote
        : latest,
    undefined
  );
  const sendableQuote = quotes.data?.data.find(
    (quote) =>
      ['draft', 'sent'].includes(quote.status) &&
      new Date(quote.validUntil) > new Date()
  );

  const actions = (
    <>
      <button
        type="button"
        className={buttonClass}
        disabled={loading || refreshing}
        onClick={reloadAll}
      >
        <PiArrowClockwise
          aria-hidden
          className={refreshing ? 'motion-safe:animate-spin' : undefined}
        />{' '}
        {refreshing ? 'Refreshing…' : 'Refresh'}
      </button>
      <button
        type="button"
        className={buttonClass}
        disabled={loading}
        onClick={() => {
          void printBusinessDocument(businessRequestDocument(row));
        }}
      >
        <PiPrinter aria-hidden /> Print request
      </button>
      {latestQuote && (
        <button
          type="button"
          className={buttonClass}
          disabled={loading}
          onClick={() => {
            void downloadBusinessQuotation(latestQuote);
          }}
        >
          <PiDownloadSimple aria-hidden /> Download quote
        </button>
      )}
      {sendableQuote && (
        <button
          type="button"
          className={buttonClass}
          disabled={loading}
          onClick={() =>
            openBusinessQuotation(
              sendableQuote,
              `${path}/quotes`,
              quotes.call,
              reloadCommerce
            )
          }
        >
          <PiPaperPlaneTilt aria-hidden /> Send quotation
        </button>
      )}
      {statusOptions.length > 0 && (
        <button
          type="button"
          className={primary}
          onClick={() => setStatusOpen((open) => !open)}
          aria-expanded={statusOpen}
        >
          <PiListChecks aria-hidden /> Update status
        </button>
      )}
    </>
  );

  return (
    <>
      {back}
      <RequestHeader
        row={row}
        organizationLink={organizationLink}
        actions={actions}
      />
      {notice?.requestId === id && (
        <p
          role="status"
          className={`mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 ${styles.confirmation}`}
        >
          <PiCheckCircle className="size-5 shrink-0" aria-hidden />{' '}
          {notice.text}
        </p>
      )}
      {request.error && (
        <Feedback
          error={`Showing the last loaded request. ${request.error}`}
          retry={request.reload}
        />
      )}
      {statusOpen && statusOptions.length > 0 && (
        <div className="mb-5 max-w-xl">
          <RequestStatusForm
            key={row.status}
            options={statusOptions}
            path={path}
            call={request.call}
            locked={request.refreshing || Boolean(request.error)}
            onSaved={() => {
              setStatusOpen(false);
              recordSuccess('Request status updated.');
            }}
          />
        </div>
      )}
      <RequestStepper
        status={row.status}
        sourced={reviewed}
        total={productLines}
        onSelect={selectTab}
      />
      <RequestTabs active={tab} onSelect={selectTab} />

      {tab === 'products' && visited.products && (
        <div className="space-y-5">
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
            <div className="min-w-0 space-y-4">
              <RequestedProducts items={row.items} />
              {editableForScan && (
                <AddProductLines
                  requestPath={path}
                  call={request.call}
                  onAdded={reloadAll}
                  disabled={request.refreshing || Boolean(request.error)}
                />
              )}
              <Attachments
                title="Uploaded procurement lists"
                records={row.attachments}
                path={`${path}/attachments`}
              />
              {editableForScan && (
                <StaffListUpload
                  path={path}
                  call={request.call}
                  reload={reloadAll}
                />
              )}
              {canTranscribe && (
                <RequestTranscription
                  path={path}
                  call={request.call}
                  reload={() => recordSuccess('Requested items saved.')}
                />
              )}
            </div>
            <section
              id="request-details"
              className={`${panel} h-fit`}
              tabIndex={-1}
            >
              <h2 className="mb-4 text-lg font-semibold">Request details</h2>
              <DataList
                rows={[
                  ['Purpose', row.purpose],
                  ['Delivery address', row.deliveryAddress],
                  ['Event date', row.eventDate && date(row.eventDate)],
                  ['Guests', row.guests],
                  [
                    'Budget',
                    row.budget == null ? undefined : money(row.budget),
                  ],
                  [
                    'Partial fulfilment',
                    row.allowPartial ? 'Allowed' : 'Not allowed',
                  ],
                  ['Substitution preference', row.substitutionPreference],
                  ['Packaging requirements', row.packagingRequirements],
                  [
                    'Recurring supply',
                    row.recurrence?.frequency
                      ? [
                          row.recurrence.frequency,
                          row.recurrence.startDate &&
                            `from ${date(row.recurrence.startDate)}`,
                        ]
                          .filter(Boolean)
                          .join(' ')
                      : undefined,
                  ],
                  ['Customer instructions', row.notes],
                ].filter(
                  (entry): entry is [string, string | number] =>
                    typeof entry[1] === 'number' || !!entry[1]
                )}
              />
            </section>
          </div>
        </div>
      )}
      {tab === 'sourcing' && visited.sourcing && (
        <SourcingWorkspace
          requestId={id}
          status={row.status}
          resource={sourcing}
          onLinesAdded={reloadAll}
          request={row}
        />
      )}
      {tab === 'quotations' && visited.quotations && (
        <div className="space-y-4">
          <QuoteComposer
            request={row}
            sourceLines={sourcing.data?.data.items}
            call={request.call}
            onSaved={reloadCommerce}
          />
          <Feedback
            busy={quotes.busy}
            error={quotes.error}
            retry={quotes.reload}
          />
          {quotes.data && (
            <QuoteHistory
              quotes={quotes.data.data}
              path={`${path}/quotes`}
              call={quotes.call}
              reload={reloadCommerce}
            />
          )}
        </div>
      )}
      {tab === 'history' && visited.history && (
        <div>
          {row.statusHistory?.length ? (
            <History entries={row.statusHistory} />
          ) : (
            <section className={panel}>
              <h2 className="text-lg font-semibold">Status history</h2>
              <p className="mt-1 text-sm text-gray-600">
                No status changes recorded.
              </p>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function RequestedProducts({ items }: { items: ProcurementRequest['items'] }) {
  const products = items.filter(isProductItem).length;
  return (
    <section
      className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-50"
      aria-labelledby="requested-product-heading"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 id="requested-product-heading" className="text-lg font-semibold">
          Requested products
        </h2>
        <span className="text-sm tabular-nums text-gray-600">
          {products} {products === 1 ? 'line' : 'lines'}
        </span>
      </div>
      {items.length ? (
        <Table
          flush
          headers={[
            'Product',
            'Size and packaging',
            'Quantity',
            'Alternatives',
          ]}
        >
          {items.map((item) =>
            !isProductItem(item) ? (
              <tr key={item._id}>
                <td
                  colSpan={4}
                  className={`${cell} ${item.lineType === 'section' ? 'bg-gray-50 font-semibold' : 'italic text-gray-600'}`}
                >
                  <span className="whitespace-pre-wrap break-words">
                    {item.name}
                  </span>
                </td>
              </tr>
            ) : (
              <tr key={item._id}>
                <td className={cell}>
                  <strong>{nameCase(item.name)}</strong>
                  {item.brand && (
                    <p className="text-gray-600">{nameCase(item.brand)}</p>
                  )}
                  {item.specifications && (
                    <p className="mt-1 whitespace-pre-wrap break-words text-gray-600">
                      {item.specifications}
                    </p>
                  )}
                </td>
                <td className={cell}>
                  {[item.size, item.packaging].filter(Boolean).join(' · ') ||
                    '—'}
                </td>
                <td className={`${cell} whitespace-nowrap tabular-nums`}>
                  {item.quantity} {item.unit}
                </td>
                <td className={cell}>
                  {item.allowAlternatives ? 'Allowed' : 'No alternatives'}
                </td>
              </tr>
            )
          )}
        </Table>
      ) : (
        <p className="border-t border-gray-100 px-4 py-4 text-sm text-gray-600 dark:border-gray-800">
          No product lines recorded.
        </p>
      )}
    </section>
  );
}
