'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { PiList, PiSquaresFour } from 'react-icons/pi';
import { label, Status } from './ui';

export type QueueView = 'list' | 'grid';

export const queueToolbar = 'mb-3 flex min-w-0 flex-wrap items-end gap-3';
export const queueFilters = 'mb-4 flex min-w-0 flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-50';
export const queueLink = 'font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand dark:text-brand-dark';
export const queueEmpty = 'rounded-xl border border-gray-200 bg-white px-5 py-10 text-center text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-50';
export const queueGrid = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3';
export const queueTab = 'relative inline-flex min-h-10 shrink-0 items-center whitespace-nowrap px-3 text-sm font-medium text-gray-600 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand aria-pressed:font-semibold aria-pressed:text-brand aria-pressed:after:absolute aria-pressed:after:inset-x-0 aria-pressed:after:bottom-0 aria-pressed:after:h-0.5 aria-pressed:after:bg-brand dark:aria-pressed:text-brand-dark';

export function QueueViewSwitch({ view, change }: { view: QueueView; change: (view: QueueView) => void }) {
  return <div className="ml-auto inline-flex shrink-0 gap-0.5 rounded-lg border border-gray-200 bg-gray-50 p-0.5 dark:border-gray-800 dark:bg-gray-100" role="group" aria-label="Record view">
    {([{ key: 'list', Icon: PiList }, { key: 'grid', Icon: PiSquaresFour }] as const).map(({ key, Icon }) => <button
      key={key} type="button" aria-pressed={view === key} onClick={() => change(key)}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-gray-600 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand aria-pressed:bg-white aria-pressed:text-brand aria-pressed:shadow-sm dark:aria-pressed:bg-gray-200 dark:aria-pressed:text-brand-dark">
      <Icon size={16} aria-hidden />{label(key)} view
    </button>)}
  </div>;
}

export function QueueCard({ title, href, status, subtitle, fields }: {
  title: string; href: string; status: string; subtitle?: string; fields: [string, ReactNode][];
}) {
  return <li className="min-w-0">
    <Link href={href} className="block h-full rounded-xl border border-gray-200 bg-white p-4 hover:border-brand/40 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-brand dark:border-gray-800 dark:bg-gray-50">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-32">
          <h3 className="break-words text-sm font-semibold text-gray-900">{title}</h3>
          {subtitle && <p className="mt-1 break-words text-xs text-gray-600">{subtitle}</p>}
        </div>
        <Status value={status} />
      </div>
      <dl className="mt-3 space-y-2 border-t border-gray-100 pt-3 text-xs dark:border-gray-800">
        {fields.map(([name, value]) => <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-2" key={name}>
          <dt className="text-gray-600">{name}</dt><dd className="break-words text-right font-medium text-gray-900">{value}</dd>
        </div>)}
      </dl>
    </Link>
  </li>;
}
