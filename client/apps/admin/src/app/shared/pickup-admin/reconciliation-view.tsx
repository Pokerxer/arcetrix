'use client';
// F1 — Pickup reconciliation by order ID (platform admin only). Read-only:
// no refund, apply, or mark-paid controls exist here by design.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'rizzui';
import { pickupAdminApi } from './api';
import { describePickupError, isAbortError } from './errors';
import { formatDateTime, formatFee, formatKobo } from './format';
import {
  humanizeCode,
  ledgerMeta,
  RECON_STATUS_OPTIONS,
  reconFlagMeta,
  reservationStateMeta,
} from './labels';
import { validateDateRange, type ReconciliationQuery } from './query';
import type { ReconciliationPage, ReconciliationStatus } from './types';
import {
  Chip,
  ErrorPanel,
  inputClass,
  PickupAdminGate,
  tdClass,
  thClass,
} from './ui';

const PAGE_SIZE = 50;

export default function ReconciliationView() {
  return (
    <PickupAdminGate>
      {(token) => <Reconciliation token={token} />}
    </PickupAdminGate>
  );
}

const EMPTY_FILTERS = {
  q: '',
  tenantId: '',
  from: '',
  to: '',
  status: '' as ReconciliationStatus | '',
  exceptionsOnly: false,
};

function Reconciliation({ token }: { token: string }) {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState<ReconciliationQuery>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReconciliationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    setLoading(true);
    setError(null);
    try {
      const result = await pickupAdminApi.reconciliation(
        token,
        { ...applied, page, limit: PAGE_SIZE },
        ac.signal
      );
      if (!ac.signal.aborted) setData(result);
    } catch (err) {
      if (!isAbortError(err)) setError(describePickupError(err));
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  }, [token, applied, page]);

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load]);

  function apply() {
    const invalid = validateDateRange(draft.from, draft.to);
    setFilterError(invalid);
    if (invalid) return;
    setPage(1);
    setApplied({ ...draft });
  }

  const totals = data?.totals;
  const pages = data
    ? Math.max(1, Math.ceil(data.total / (data.limit || PAGE_SIZE)))
    : 1;

  return (
    <div className="min-w-0 space-y-5">
      <header>
        <h1 className="text-xl font-semibold text-gray-900">
          Pickup reconciliation
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-600">
          One row per Inspect &amp; Pay at Pickup order. Check: customer payment
          − provider fee = vendor payout + DH margin. Read-only.
        </p>
      </header>

      <form
        className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <label className="text-sm">
          Order ID or payment reference
          <input
            className={`mt-1 ${inputClass}`}
            value={draft.q}
            onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            placeholder="DH-PU-00001"
          />
        </label>
        <label className="text-sm">
          Vendor (tenant ID)
          <input
            className={`mt-1 ${inputClass}`}
            value={draft.tenantId}
            onChange={(e) => setDraft({ ...draft, tenantId: e.target.value })}
          />
        </label>
        <label className="text-sm">
          Status
          <select
            className={`mt-1 ${inputClass}`}
            value={draft.status}
            onChange={(e) =>
              setDraft({
                ...draft,
                status: e.target.value as ReconciliationStatus | '',
              })
            }
          >
            {RECON_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          From
          <input
            type="date"
            className={`mt-1 ${inputClass}`}
            value={draft.from}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
        </label>
        <label className="text-sm">
          To
          <input
            type="date"
            className={`mt-1 ${inputClass}`}
            value={draft.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </label>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.exceptionsOnly}
            onChange={(e) =>
              setDraft({ ...draft, exceptionsOnly: e.target.checked })
            }
          />
          Exceptions only
        </label>
        <Button type="submit">Apply</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDraft(EMPTY_FILTERS);
            setApplied({});
            setPage(1);
            setFilterError(null);
          }}
        >
          Reset
        </Button>
        {filterError && (
          <p role="alert" className="w-full text-sm text-red-700">
            {filterError}
          </p>
        )}
      </form>

      {error && <ErrorPanel message={error} onRetry={() => void load()} />}

      {totals && (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {[
            ['Customer payments', formatKobo(totals.customerPaidMinor)],
            ['Vendor payout payable', formatKobo(totals.vendorPayoutMinor)],
            ['DH commission', formatKobo(totals.commissionMinor)],
            [
              'Known fees',
              `${formatKobo(totals.knownFeesMinor)}${totals.unknownFeeCount ? ` + ${totals.unknownFeeCount} pending` : ''}`,
            ],
            [
              `Net margin${totals.netMarginIsEstimate ? ' (estimate)' : ''}`,
              formatKobo(totals.netMarginMinor),
            ],
            ['Refunds', formatKobo(totals.refundsMinor)],
            ['Orders', String(totals.count)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border bg-white p-3">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {data && data.exceptions.length > 0 && (
        <section
          className="rounded-xl border border-amber-200 bg-amber-50 p-4"
          aria-labelledby="pickup-exceptions"
        >
          <h2
            id="pickup-exceptions"
            className="text-sm font-semibold text-amber-900"
          >
            Exceptions ({data.exceptions.length})
          </h2>
          <ul className="mt-2 space-y-1 text-sm">
            {data.exceptions.map((ex, i) => {
              const meta = reconFlagMeta(ex.flag);
              return (
                <li
                  key={`${ex.flag}-${ex.reservationId ?? ex.suspenseId ?? i}`}
                  className="flex flex-wrap items-center gap-2"
                >
                  {meta && <Chip meta={meta} />}
                  <span>{ex.detail}</span>
                  {ex.suspenseId && (
                    <span className="text-xs text-gray-500">
                      Suspense {ex.suspenseId}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {loading && !data ? (
        <div
          className="h-40 animate-pulse rounded-xl bg-gray-100"
          aria-label="Loading reconciliation"
        />
      ) : data && data.rows.length === 0 ? (
        <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">
          No pickup orders match these filters.
        </p>
      ) : data ? (
        <div
          className={`overflow-x-auto rounded-xl border bg-white ${loading ? 'opacity-60' : ''}`}
        >
          <table className="w-full min-w-[1080px]">
            <thead className="bg-gray-50">
              <tr>
                {[
                  'Order',
                  'Vendor · branch',
                  'State',
                  'Customer payment',
                  'Provider fee',
                  'Vendor payout',
                  'DH margin',
                  'POS sale',
                  'Ledger',
                  'Flag',
                  '',
                ].map((h) => (
                  <th key={h} scope="col" className={thClass}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {data.rows.map((row) => {
                const flag = reconFlagMeta(row.flag);
                const isOpen = open === row.reservationId;
                return (
                  <Fragment key={row.reservationId}>
                    <tr>
                      <td className={`${tdClass} font-medium text-gray-900`}>
                        {row.number}
                        {row.reference && (
                          <span className="block break-all text-xs text-gray-500">
                            {row.reference}
                          </span>
                        )}
                      </td>
                      <td className={tdClass}>
                        {row.tenantName}
                        <span className="block text-xs text-gray-500">
                          {row.branchName}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <Chip meta={reservationStateMeta(row.state)} />
                      </td>
                      <td className={`${tdClass} tabular-nums`}>
                        {formatKobo(row.customerPaidMinor)}
                      </td>
                      <td className={`${tdClass} tabular-nums`}>
                        {formatFee(row.providerFeeMinor, 'fee pending')}
                      </td>
                      <td className={`${tdClass} tabular-nums`}>
                        {formatKobo(row.vendorPayoutMinor)}
                      </td>
                      <td className={`${tdClass} tabular-nums`}>
                        {formatKobo(row.marginMinor)}
                      </td>
                      <td className={tdClass}>{row.links.sale ?? 'none'}</td>
                      <td className={tdClass}>
                        <Chip meta={ledgerMeta(row.ledger)} />
                      </td>
                      <td className={tdClass}>
                        {flag ? <Chip meta={flag} /> : '—'}
                      </td>
                      <td className={tdClass}>
                        <Button
                          size="sm"
                          variant="text"
                          aria-expanded={isOpen}
                          onClick={() =>
                            setOpen(isOpen ? null : row.reservationId)
                          }
                        >
                          {isOpen ? 'Hide' : 'Details'}
                        </Button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={11} className="bg-gray-50 px-3 py-3">
                          <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                            {[
                              [
                                'Provider',
                                row.provider ? humanizeCode(row.provider) : '—',
                              ],
                              ['Created', formatDateTime(row.createdAt)],
                              [
                                'Payment verified',
                                formatDateTime(row.verifiedAt),
                              ],
                              ['Collected', formatDateTime(row.collectedAt)],
                              [
                                'Agreement version',
                                row.agreementVersion === null
                                  ? '—'
                                  : `v${row.agreementVersion}`,
                              ],
                              ['POS sale ref', row.links.sale ?? 'none'],
                              [
                                'Stock deduction ref',
                                row.links.stock ?? 'none',
                              ],
                              [
                                'Commission entry ref',
                                row.links.commission ?? 'none',
                              ],
                            ].map(([label, value]) => (
                              <div key={label}>
                                <dt className="text-xs text-gray-500">
                                  {label}
                                </dt>
                                <dd className="break-all">{value}</dd>
                              </div>
                            ))}
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {data && pages > 1 && (
        <nav
          className="flex items-center justify-between text-sm"
          aria-label="Reconciliation pages"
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
            Page {data.page} of {pages} · {data.total} orders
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
    </div>
  );
}
