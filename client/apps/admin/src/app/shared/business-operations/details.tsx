'use client';

import type { ReactNode } from 'react';
import { useBusinessAction, useBusinessApi } from './business-api';
import type { Attachment, StatusEntry } from './records';
import { buttonClass, date, Feedback, label, panel } from './ui';

export function DataList({ rows, compact = false }: { rows: [string, ReactNode][]; compact?: boolean }) {
  const layout = compact
    ? 'grid grid-cols-2 divide-x divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white sm:grid-cols-3 xl:grid-cols-5 dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-50'
    : 'grid gap-x-6 gap-y-4 sm:grid-cols-2';
  return <dl className={layout}>
    {rows.map(([term, value]) => <div className={`min-w-0 break-words ${compact ? 'border-b border-gray-100 p-3 xl:border-b-0 dark:border-gray-800' : ''}`} key={term}>
      <dt className="text-xs font-medium text-gray-600">{term}</dt>
      <dd className="mt-1 text-sm">{value ?? '—'}</dd>
    </div>)}
  </dl>;
}

export function History({ entries }: { entries?: StatusEntry[] }) {
  if (!entries?.length) return null;
  return <section className={panel}>
    <h2 className="mb-4 text-lg font-semibold">Status history</h2>
    <ol className="divide-y divide-gray-200 text-sm">
      {[...entries].reverse().map((entry, index) => <li className="py-3" key={index}>
        <strong>{entry.status ? label(entry.status) : entry.tier ? `Membership changed to ${label(entry.tier)}` : 'Account review'}</strong><span className="ml-2 text-gray-600">{date(entry.at || entry.changedAt)}</span>
        {entry.note && <p className="mt-1 whitespace-pre-wrap">{entry.note}</p>}
      </li>)}
    </ol>
  </section>;
}

export function Attachments({ records, path, title }: { records?: Attachment[]; path: string; title: string }) {
  const { download } = useBusinessApi();
  const action = useBusinessAction();
  if (!records?.length) return null;
  return <section className={panel}>
    <h2 className="mb-4 text-lg font-semibold">{title}</h2>
    <Feedback error={action.failure} />
    <ul className="space-y-2">
      {records.map((file) => <li key={file._id}>
        <button type="button" className={buttonClass} disabled={action.working} onClick={() => {
          void action.perform(() => download(`${path}/${file._id}`, file.name), 'Download started.');
        }}>{file.name} <span className="sr-only">download</span></button>
      </li>)}
    </ul>
    {action.notice && <p role="status" className="mt-3 text-sm">{action.notice}</p>}
  </section>;
}
