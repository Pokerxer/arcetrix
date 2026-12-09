'use client';

import type { ReactNode } from 'react';
import { buttonClass, fieldClass } from '../market-foundation/workspace';
import type { Pagination } from './business-api';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency';

export { buttonClass };
export const inputClass = fieldClass;
export const panel = 'rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-50 md:p-6';
export const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50';
export const cell = 'px-4 py-3 align-top';

export function Heading({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0">
      <h1 className="break-words text-xl font-bold text-gray-900">{title}</h1>
      {children && <div className="mt-1 max-w-3xl text-sm leading-5 text-gray-600">{children}</div>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium">{label}{children}</label>;
}

export function Feedback({ busy, error, retry }: { busy?: boolean; error?: string; retry?: () => void }) {
  if (error) return <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-red-200 p-3 text-sm text-red-700 dark:text-red-400">
    <span>{error}</span>
    {retry && <button type="button" className={buttonClass} onClick={retry}>Retry</button>}
  </div>;
  return busy ? <p role="status" className="py-3 text-sm text-gray-600">Loading…</p> : null;
}

export function Pages({ pagination, change }: { pagination?: Pagination; change: (page: number) => void }) {
  if (!pagination || pagination.total <= pagination.limit) return null;
  const last = Math.ceil(pagination.total / pagination.limit);
  return <nav aria-label="Results pagination" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
    <button type="button" className={buttonClass} onClick={() => change(pagination.page - 1)} disabled={pagination.page <= 1}>Previous</button>
    <span>Page {pagination.page} of {last}</span>
    <button type="button" className={buttonClass} onClick={() => change(pagination.page + 1)} disabled={pagination.page >= last}>Next</button>
  </nav>;
}

export function label(value?: string) {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase());
}

/** Product names display title-cased: every word starts with a capital.
 *  Already-capitalised words stay untouched, and units like "70cl" are
 *  never mid-capped because the letter must follow a word separator. */
export function nameCase(value: string) {
  return value.replace(/(^|[\s\-–—·(])([a-z])/g, (_, separator, letter) => separator + letter.toUpperCase());
}

export function Status({ value }: { value: string }) {
  const tone = ['approved', 'payment_confirmed', 'paid', 'delivered', 'completed'].includes(value)
    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
    : ['cancelled', 'rejected', 'suspended', 'expired', 'quotation_rejected'].includes(value)
      ? 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
      : ['pending_verification', 'additional_information_required', 'awaiting_payment', 'revision_requested', 'partially_paid'].includes(value)
        ? 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
        : 'bg-gray-100 text-gray-800';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{label(value)}</span>;
}

export function date(value?: string) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' }).format(parsed);
}

export function money(value: number) {
  return new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode() }).format(value);
}

export function Table({ headers, children, flush = false }: { headers: string[]; children: ReactNode; flush?: boolean }) {
  return <div className={`overflow-x-auto ${flush ? 'border-t border-gray-100 dark:border-gray-800' : 'rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-50'}`}>
    <table className="w-full border-collapse text-left text-sm">
      <thead className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-600 dark:border-gray-800 dark:bg-gray-100">
        <tr>{headers.map((header) => <th scope="col" className={cell} key={header}>{header}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-gray-100 dark:divide-gray-800 [&>tr:hover]:bg-gray-50 dark:[&>tr:hover]:bg-gray-100">{children}</tbody>
    </table>
  </div>;
}
