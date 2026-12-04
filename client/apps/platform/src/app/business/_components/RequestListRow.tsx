import Link from 'next/link';
import { PiArrowRight, PiCalendar, PiClipboardText, PiPackage, PiTrash } from 'react-icons/pi';
import { quietButton } from './BusinessUI';
import { requestHref } from './business-api';
import { businessDate, businessLabel, type ProcurementRequest } from './business-types';

export const requestStages = [
  ['drafts', 'Drafts'],
  ['active', 'Active requests'],
  ['quotations', 'Quotations'],
  ['payments', 'Payment due'],
  ['deliveries', 'Deliveries'],
] as const;

const quoteStatuses = ['quotation_sent', 'customer_reviewing'];
const paymentStatuses = ['quotation_accepted', 'awaiting_payment', 'partially_paid'];
const deliveryStatuses = ['ready_for_dispatch', 'out_for_delivery', 'partially_delivered', 'delivered', 'completed'];

export default function RequestListRow({ row, organisationId, savedList, writable, busy, active, onChange }: {
  row: ProcurementRequest;
  organisationId: string;
  savedList: boolean;
  writable: boolean;
  busy: boolean;
  active: boolean;
  onChange: (operation: 'duplicate' | 'delete') => void;
}) {
  const title = row.title || 'Untitled request';
  const quote = quoteStatuses.includes(row.status);
  const payment = paymentStatuses.includes(row.status);
  const delivery = deliveryStatuses.includes(row.status);
  const draft = row.status === 'draft';
  const href = requestHref(organisationId, row._id);
  const actionHref = quote || payment ? `${href}#business-quotations` : delivery ? `${href}#request-progress` : href;
  const action = quote ? 'Open quote' : payment ? 'View payment' : delivery ? 'Track order' : draft && writable ? 'Resume draft' : 'View request';
  const badge = quote || payment ? 'bg-amber-50 text-amber-900' : ['delivered', 'completed'].includes(row.status)
    ? 'bg-emerald-50 text-emerald-800' : 'bg-zinc-100 text-zinc-700';
  const count = row.items?.length || 0;

  return <li className="grid min-w-0 gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-red-100 bg-red-50 text-[#b20202]">
        {savedList ? <PiClipboardText size={19} aria-hidden /> : <PiPackage size={19} aria-hidden />}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={href} className="min-w-0 break-words font-semibold text-zinc-950 hover:text-[#b20202] hover:underline">{title}</Link>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>{savedList ? 'Saved list' : businessLabel(row.status)}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600">
          {count > 0 && <span>{count} {count === 1 ? 'product line' : 'product lines'}</span>}
          {row.updatedAt && <span>Updated {businessDate(row.updatedAt)}</span>}
          {row.deliveryDate && !savedList && <span className="inline-flex items-center gap-1"><PiCalendar aria-hidden /> Requested for {businessDate(row.deliveryDate)}</span>}
          {row.recurrence && !savedList && <span>{businessLabel(row.recurrence.frequency)} supply</span>}
        </div>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
      {savedList && writable
        ? <button type="button" className={quietButton} disabled={busy} onClick={() => onChange('duplicate')}>Use this list</button>
        : <Link href={actionHref} className={quietButton}>{savedList ? 'View list' : action} <PiArrowRight aria-hidden /></Link>}
      {draft && writable && <button type="button" className="grid size-11 place-items-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-red-50 hover:text-[#b20202] focus-visible:outline-2 focus-visible:outline-[#b20202] disabled:opacity-50"
        aria-label={`Delete ${title}`} disabled={busy} onClick={() => onChange('delete')}><PiTrash size={17} aria-hidden /></button>}
      {active && <span role="status" className="text-xs text-zinc-600">Updating…</span>}
    </div>
  </li>;
}
