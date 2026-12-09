'use client';

import { useState } from 'react';
import { PiPlus } from 'react-icons/pi';
import { queueFilters } from './queue-view';
import { useBusinessAction, useBusinessResource } from './business-api';
import type { Supplier, SupplierPage } from './sourcing-types';
import { buttonClass, Feedback, Field, Heading, inputClass, label, Pages, panel, primary, Status } from './ui';
import { getCurrencySymbol } from '@/lib/currency';

const path = '/admin/suppliers';
const types = ['wholesaler', 'distributor', 'importer', 'manufacturer', 'other'];
const statuses = ['pending', 'verified', 'suspended'];

export default function Suppliers() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState({ q: '', status: '', page: 1 });
  const [selected, setSelected] = useState<Supplier | 'new'>();
  const params = new URLSearchParams({ ...filter, limit: '25', page: String(filter.page) });
  const resource = useBusinessResource<SupplierPage>(`${path}?${params}`);
  const data = resource.data?.data;

  return <>
    <Heading title="External suppliers" actions={<button type="button" className={primary} onClick={() => setSelected('new')}>
      <PiPlus aria-hidden /> Add supplier
    </button>}>Manage the sourcing directory and verify suppliers.</Heading>
    <form className={queueFilters} onSubmit={(event) => {
      event.preventDefault();
      setFilter({ ...filter, q: query.trim(), page: 1 });
    }}>
      <Field label="Supplier name"><input type="search" className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} /></Field>
      <button type="submit" className={buttonClass}>Search suppliers</button>
      <Field label="Status"><select className={inputClass} value={filter.status} onChange={(event) => setFilter({ ...filter, status: event.target.value, page: 1 })}>
        <option value="">All statuses</option>
        {statuses.map((value) => <option value={value} key={value}>{label(value)}</option>)}
      </select></Field>
    </form>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <Feedback busy={resource.busy} error={resource.error} retry={resource.reload} />
        {data && <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-50">
          {data.suppliers.map((supplier) => <li key={supplier._id}>
            <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" onClick={() => setSelected(supplier)} aria-pressed={selected != null && selected !== 'new' && selected._id === supplier._id}>
              <span><strong>{supplier.name}</strong><span className="mt-1 block text-sm text-gray-600">{label(supplier.type)}{supplier.contactName && ` · ${supplier.contactName}`}</span></span>
              <Status value={supplier.status} />
            </button>
          </li>)}
          {!data.suppliers.length && <li className="p-6 text-sm text-gray-600">No suppliers match these filters.</li>}
        </ul>}
        <Pages pagination={data} change={(page) => setFilter({ ...filter, page })} />
      </div>
      {selected && <SupplierForm key={selected === 'new' ? 'new' : selected._id}
        supplier={selected === 'new' ? undefined : selected}
        call={resource.call}
        close={() => setSelected(undefined)}
        onSaved={(saved) => { setSelected(saved); resource.reload(); }}
      />}
    </div>
  </>;
}

function SupplierForm({ supplier, close, call, onSaved }: {
  supplier?: Supplier;
  close: () => void;
  call: ReturnType<typeof useBusinessResource>['call'];
  onSaved: (saved: Supplier) => void;
}) {
  const action = useBusinessAction();
  const [status, setStatus] = useState(supplier?.status || 'pending');
  const shortFields = [
    { key: 'name', name: 'Supplier name', limit: 150, required: true, type: 'text' },
    { key: 'contactName', name: 'Contact name', limit: 120, type: 'text' },
    { key: 'email', name: 'Email', limit: 150, type: 'email' },
    { key: 'phone', name: 'Phone', limit: 40, type: 'tel' },
  ] as const;
  const longFields = [
    { key: 'address', name: 'Address', limit: 400 },
    { key: 'paymentTerms', name: 'Payment terms', limit: 400 },
    { key: 'authenticityEvidence', name: 'Authenticity evidence', limit: 1500 },
    { key: 'notes', name: 'Internal notes', limit: 3000 },
  ] as const;
  const listFields = [{ key: 'categories', name: 'Categories' }, { key: 'brands', name: 'Brands' }, { key: 'coverage', name: 'Delivery coverage' }] as const;

  return <form className={`${panel} space-y-4`} onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) || '').trim();
    const fields = Object.fromEntries([...shortFields, ...longFields].map(({ key }) => [key, text(key)]));
    const lists = Object.fromEntries(listFields.map(({ key }) => [key, text(key).split(',').map((entry) => entry.trim()).filter(Boolean)]));
    void action.perform(async () => {
      const response = await call<Supplier>(supplier ? `${path}/${supplier._id}` : path, supplier ? 'PATCH' : 'POST', {
        ...fields, ...lists, type: text('type'), status,
        ...(text('minimumOrder') && { minimumOrder: Number(text('minimumOrder')) }),
        ...(text('leadDays') && { leadDays: Number(text('leadDays')) }),
      });
      onSaved(response.data);
    }, 'Supplier saved.');
  }}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{supplier ? supplier.name : 'Add external supplier'}</h2>
      <button type="button" className={buttonClass} onClick={close}>Close</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {shortFields.map((field) => <Field label={field.name} key={field.key}>
        <input name={field.key} className={inputClass} defaultValue={supplier?.[field.key]} type={field.type} maxLength={field.limit} required={'required' in field && field.required} />
      </Field>)}
      <Field label="Supplier type"><select name="type" className={inputClass} defaultValue={supplier?.type || 'wholesaler'}>
        {types.map((type) => <option key={type} value={type}>{label(type)}</option>)}
      </select></Field>
      <Field label="Verification status"><select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}>
        {statuses.map((entry) => <option key={entry} value={entry}>{label(entry)}</option>)}
      </select></Field>
      <Field label={`Minimum order (${getCurrencySymbol()})`}><input name="minimumOrder" className={inputClass} type="number" min="0" step="0.01" defaultValue={supplier?.minimumOrder} /></Field>
      <Field label="Lead time (days)"><input name="leadDays" className={inputClass} type="number" min="0" max="365" defaultValue={supplier?.leadDays} /></Field>
    </div>
    {listFields.map(({ key, name }) => <Field key={key} label={`${name}, comma separated`}><input className={inputClass} name={key} defaultValue={supplier?.[key]?.join(', ')} /></Field>)}
    {longFields.map(({ key, name, limit }) => <Field key={key} label={name}><textarea name={key} className={inputClass} defaultValue={supplier?.[key]} maxLength={limit} required={key === 'authenticityEvidence' && status === 'verified'} /></Field>)}
    <Feedback error={action.failure} />
    {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
    <button type="submit" className={primary} disabled={action.working}>{action.working ? 'Saving…' : 'Save supplier'}</button>
  </form>;
}
