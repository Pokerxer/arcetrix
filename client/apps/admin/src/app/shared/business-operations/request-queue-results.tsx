import Link from 'next/link';
import { PiArrowRight, PiWarningCircle } from 'react-icons/pi';
import { QueueCard, queueGrid, queueLink, type QueueView } from './queue-view';
import { isDeliveryOverdue, productLineCount } from './request-queue-logic';
import type { ProcurementRequest } from './records';
import { date, label, Status } from './ui';

function Delivery({ row }: { row: ProcurementRequest }) {
  return <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
    <span>{row.deliveryDate ? date(row.deliveryDate) : 'No date set'}</span>
    {isDeliveryOverdue(row) && <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 dark:bg-rose-950 dark:text-rose-200">
      <PiWarningCircle aria-hidden /> Overdue
    </span>}
  </span>;
}

export default function RequestQueueResults({ rows, view, href }: {
  rows: ProcurementRequest[];
  view: QueueView;
  href: (id: string) => string;
}) {
  return <ul className={view === 'grid'
    ? queueGrid
    : 'divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-50'}>
    {rows.map(row => {
      const title = row.title || 'Untitled request';
      const business = typeof row.organization === 'object' ? row.organization?.registeredName : undefined;
      const products = productLineCount(row);
      const updated = date(row.updatedAt ?? row.createdAt);
      const created = date(row.createdAt);
      const recurrence = row.recurrence && label(row.recurrence.frequency);
      const url = href(row._id);

      if (view === 'grid') return <QueueCard key={row._id} title={title} href={url} status={row.status}
        subtitle={business} fields={[
          ['Product lines', products], ['Requested delivery', <Delivery key="delivery" row={row} />],
          ['Last updated', updated], ['Created', created],
          ...(recurrence ? [['Recurring supply', recurrence] as [string, string]] : []),
        ]} />;

      return <li key={row._id} className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 px-4 py-3 first:rounded-t-xl last:rounded-b-xl hover:bg-gray-50 focus-within:outline focus-within:outline-2 focus-within:outline-offset-[-2px] focus-within:outline-brand dark:hover:bg-gray-100 dark:focus-within:outline-brand-dark sm:px-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.85fr)_auto] xl:items-center">
        <div className="col-span-2 min-w-0 xl:col-span-1">
          <Link href={url} className={`break-words text-sm after:absolute after:inset-0 ${queueLink}`}>{title}</Link>
          {business && <p className="mt-0.5 break-words text-sm text-gray-700">{business}</p>}
          <p className="mt-0.5 break-words text-xs text-gray-600">
            {products} {products === 1 ? 'product line' : 'product lines'}{recurrence && ` · ${recurrence} supply`}
          </p>
        </div>
        <div className="col-start-1 row-start-2 min-w-0 xl:col-start-2 xl:row-start-1"><Status value={row.status} /></div>
        <div className="col-start-2 row-start-2 min-w-0 text-xs text-gray-600 xl:col-start-3 xl:row-start-1">
          <p>Requested delivery</p>
          <div className="mt-0.5 text-sm font-medium text-gray-900"><Delivery row={row} /></div>
        </div>
        <div className="col-span-2 col-start-1 min-w-0 text-xs text-gray-600 xl:col-span-1 xl:col-start-4 xl:row-start-1">
          <p>Updated {updated}</p>
          {row.createdAt && <p className="mt-0.5">Created {created}</p>}
        </div>
        <PiArrowRight aria-hidden className="col-start-3 row-start-1 mt-0.5 size-4 text-brand dark:text-brand-dark xl:col-start-5 xl:mt-0" />
      </li>;
    })}
  </ul>;
}
