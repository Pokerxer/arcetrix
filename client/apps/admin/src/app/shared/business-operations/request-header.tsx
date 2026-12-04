'use client';

import { useState } from 'react';
import { useBusinessAction, type useBusinessResource } from './business-api';
import { DataList } from './details';
import { isProductItem, type ProcurementRequest } from './records';
import { buttonClass, date, Feedback, Field, inputClass, label, money, panel, primary, Status } from './ui';

export default function RequestHeader({ row, organizationLink, actions }: {
  row: ProcurementRequest;
  organizationLink?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const organization = typeof row.organization === 'object' && row.organization;
  return <header className="mb-4 space-y-4">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 break-words text-xl font-bold text-gray-900">{row.title || 'Untitled request'}</h1>
        <Status value={row.status} />
      </div>
      {organization && <p className="mt-1 break-words text-sm text-gray-600">{organizationLink}</p>}
    </div>
    <DataList compact rows={[
      ['Business', organizationLink],
      ['Requested delivery', date(row.deliveryDate)],
      ['Products', row.items.filter(isProductItem).length],
      ['Uploaded lists', row.attachments?.length ?? 0],
      ['Created', date(row.createdAt)],
    ]} />
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}

export function RequestStatusForm({ options, path, call, onSaved, locked }: {
  options: string[];
  path: string;
  call: ReturnType<typeof useBusinessResource>['call'];
  onSaved: () => void;
  locked: boolean;
}) {
  const action = useBusinessAction();
  const [next, setNext] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const cancelled = next === 'cancelled';
  const blocked = locked || action.working;
  return <form className={`${panel} space-y-4`} onSubmit={event => {
    event.preventDefault();
    if (blocked || !options.includes(next) || (cancelled && !confirmed)) return;
    const form = event.currentTarget;
    const note = new FormData(form).get('note');
    void action.perform(async () => {
      await call(path, 'PATCH', { status: next, note });
      form.reset();
      setNext('');
      setConfirmed(false);
      onSaved();
    }, '');
  }}>
    <h2 className="text-lg font-semibold">Update request status</h2>
    <Field label="Next status"><select name="status" className={inputClass} required disabled={blocked} value={next} onChange={event => { setNext(event.target.value); setConfirmed(false); }}>
      <option value="">Choose an action</option>
      {options.map(value => <option key={value} value={value}>{label(value)}</option>)}
    </select></Field>
    <Field label="Internal status note"><textarea name="note" rows={2} disabled={blocked} className={inputClass} maxLength={2000} /></Field>
    {cancelled && <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
      <input type="checkbox" className="mt-1" checked={confirmed} disabled={blocked} onChange={event => setConfirmed(event.target.checked)} />
      Confirm cancellation of this request
    </label>}
    <Feedback error={action.failure} />
    {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
    <button type="submit" className={primary} disabled={blocked || !options.includes(next) || (cancelled && !confirmed)}>
      {action.working ? 'Saving…' : 'Update status'}
    </button>
  </form>;
}
