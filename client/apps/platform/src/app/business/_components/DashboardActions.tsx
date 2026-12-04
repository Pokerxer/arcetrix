import Link from 'next/link';
import { PiArrowRight, PiFileText, PiWallet } from 'react-icons/pi';
import { panel } from './BusinessUI';
import { requestHref, requestsHref } from './business-api';
import { businessDate, naira } from './business-types';

interface ActionItem { quote: string; request: string; title?: string; amount: number; validUntil?: string }
export type DashboardQueues = Record<'quotes' | 'payments', { total: number; items: ActionItem[] }>;

const groups = [
  { key: 'quotes', label: 'Quotes awaiting review', Icon: PiFileText, empty: 'No current quotes to review.' },
  { key: 'payments', label: 'Payments due', Icon: PiWallet, empty: 'No payments are due.' },
] as const;

export default function DashboardActions({ orgId, queues }: { orgId: string; queues: DashboardQueues }) {
  return <section aria-labelledby="business-action-heading">
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="business-action-heading" tabIndex={-1} className="scroll-mt-32 text-xl font-semibold sm:text-2xl">Quotes and payments</h2>
      <Link href={requestsHref(orgId)} className="py-2 text-sm font-semibold text-[#b20202] hover:underline">All procurement requests</Link>
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      {groups.map(({ key, label, Icon, empty }) => {
        const { total, items } = queues[key];
        return <section className={`${panel} min-w-0`} key={key}>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-50 text-[#b20202]"><Icon className="size-5" aria-hidden /></span>
            <h3 className="flex-1 font-semibold">{label}</h3>
            <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold tabular-nums text-[#b20202]">{total}</span>
          </div>
          {items.length ? <ul className="mt-3 divide-y divide-zinc-100">
            {items.map(item => <li key={item.quote}>
              <Link href={`${requestHref(orgId, item.request)}&quote=${encodeURIComponent(item.quote)}#business-quotations`}
                className="group flex min-h-14 items-center gap-3 py-3 text-[#b20202] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-semibold group-hover:underline">{item.title || 'Untitled request'}</span>
                  <span className="mt-1 block text-xs text-zinc-600">{key === 'quotes' ? `Valid until ${businessDate(item.validUntil)}` : `${naira.format(item.amount)} outstanding`}</span>
                </span>
                <PiArrowRight aria-hidden className="shrink-0" />
              </Link>
            </li>)}
          </ul> : <p className="mt-4 text-sm text-zinc-600">{empty}</p>}
          {total > items.length && <Link href={`${requestsHref(orgId)}&stage=${key === 'quotes' ? 'quotations' : 'payments'}`}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#b20202] hover:underline">
            {key === 'quotes' ? 'View quotation requests' : 'View payment requests'} <PiArrowRight aria-hidden />
          </Link>}
        </section>;
      })}
    </div>
  </section>;
}
