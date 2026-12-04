'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PiCheck, PiClipboardText, PiPlus } from 'react-icons/pi';
import { procurementLineKey, useProcurement, type ProcurementLine } from '@/context/ProcurementContext';

export function ProcurementCount({ className = '', dark = false }: { className?: string; dark?: boolean }) {
  const { organization, items, listHref } = useProcurement();
  if (!organization) return null;
  const count = items.length;
  return <Link href={listHref} aria-label={`Procurement list, ${count} ${count === 1 ? 'line' : 'lines'}`} title="Procurement list"
    className={`relative inline-flex size-11 shrink-0 items-center justify-center rounded-xl border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202] ${dark ? 'border-white/25 bg-white/10 text-white hover:bg-white/15' : 'border-red-100 bg-red-50 text-[#b20202] hover:border-red-200 hover:bg-red-100'} ${className}`}>
    <PiClipboardText aria-hidden size={19} />
    {count > 0 && <span aria-hidden className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-[#b20202] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">{count > 99 ? '99+' : count}</span>}
  </Link>;
}

export function AddToProcurement({ line, className = '', compact = false }: { line: ProcurementLine; className?: string; compact?: boolean }) {
  const { organization, items, addItems, listHref } = useProcurement();
  const [feedback, setFeedback] = useState<{ key: string; success: boolean }>();
  if (!organization || !line.product || !/^[a-f0-9]{24}$/i.test(line.product)) return null;
  const lineKey = procurementLineKey(line);
  const key = `${organization._id}:${lineKey}`;
  const staged = items.find(item => procurementLineKey(item) === lineKey);
  const current = feedback?.key === key ? feedback : undefined;
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#b20202]';

  return <div className={`min-w-0 ${compact ? 'mt-2' : ''} ${className}`} onClick={event => event.stopPropagation()}>
    <div className={`inline-flex min-h-11 max-w-full items-stretch overflow-hidden rounded-lg border ${staged ? 'border-gray-200 bg-gray-50' : 'border-red-200 bg-white'}`}>
      {staged && <Link href={listHref} aria-label={`View procurement list, ${staged.quantity} of ${line.name} added`}
        className={`flex min-w-0 items-center gap-1.5 px-2 text-xs font-semibold text-gray-800 hover:bg-gray-100 ${focus}`}>
        <PiCheck aria-hidden className="shrink-0 text-[#b20202]" /><span>View list <span className="tabular-nums text-gray-500">({staged.quantity})</span></span>
      </Link>}
      <button type="button" aria-label={staged ? `Add more ${line.name} to procurement` : undefined}
        className={`inline-flex items-center justify-center gap-1.5 px-2 text-left text-xs font-semibold leading-tight text-[#b20202] hover:bg-red-50 ${focus} ${staged ? 'min-w-11 shrink-0 border-l border-gray-200' : 'min-w-0 py-2.5'}`}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          setFeedback({ key, success: addItems([line]) });
        }}>
        <PiPlus aria-hidden className="shrink-0" />{!staged && 'Add to procurement'}
      </button>
    </div>
    <span role="status" className="sr-only">{current?.success && staged ? `${staged.quantity} of ${line.name} in procurement for ${organization.tradingName || organization.registeredName}.` : ''}</span>
    {current?.success === false && <p role="alert" className="mt-1 text-xs text-[#b20202]">Could not add item. Try again.</p>}
  </div>;
}

export function CopyCartToProcurement({ lines }: { lines: ProcurementLine[] }) {
  const { organization, organizations, selectOrganization, addItems, listHref } = useProcurement();
  const [feedback, setFeedback] = useState<{ organization: string; success: boolean }>();
  if (!organization || !lines.length) return null;
  const current = feedback?.organization === organization._id ? feedback : undefined;
  return <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
    {organizations.length > 1 && <label className="text-sm">Business organisation{' '}
      <select className="min-h-11 rounded-md border border-gray-300 px-2" value={organization._id} onChange={event => selectOrganization(event.target.value)}>
        {organizations.map(org => <option key={org._id} value={org._id}>{org.tradingName || org.registeredName}</option>)}
      </select>
    </label>}
    <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold text-[var(--red)] hover:underline focus-visible:outline-2 focus-visible:outline-red-600"
      onClick={() => setFeedback({ organization: organization._id, success: addItems(lines, 'copy') })}>
      <PiClipboardText aria-hidden size={18} /> Copy cart to procurement
    </button>
    {current && <p role={current.success ? 'status' : 'alert'} className="text-sm text-gray-700">
      {current.success ? <>Items copied to {organization.tradingName || organization.registeredName}. <Link className="underline" href={listHref}>View procurement list</Link></> : 'Could not copy the cart. Check your list and try again.'}
    </p>}
  </div>;
}
