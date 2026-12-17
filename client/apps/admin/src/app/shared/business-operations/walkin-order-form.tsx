'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PiPlus, PiTrash, PiX } from 'react-icons/pi';
import { routes } from '@/config/routes';
import { useBusinessAction, useBusinessApi } from './business-api';
import { buttonClass, Feedback, Field, inputClass, panel, primary } from './ui';
import { walkinLines, type WalkinLine } from './request-queue-logic';

const blankItem: WalkinLine = { name: '', quantity: '', unit: '', size: '', packaging: '' };

/** Staff create a procurement request for a business that is not registered
 *  on the platform: a lightweight walk-in business record plus the request,
 *  which then runs the standard sourcing → quotation → payment pipeline.
 *  Product lines are optional — blank rows are skipped, and lines can be
 *  added on the request page afterwards (manually or by scan-and-match). */
export default function WalkinOrderForm({ id, onClose, focusOnOpen, requestHref }: {
  id?: string;
  onClose?: () => void;
  focusOnOpen?: boolean;
  requestHref?: (id: string) => string;
}) {
  const router = useRouter();
  const businessName = useRef<HTMLInputElement>(null);
  const action = useBusinessAction();
  const { call } = useBusinessApi();
  const [business, setBusiness] = useState({ registeredName: '', contactName: '', email: '', phone: '', address: '', city: '', state: '' });
  const [request, setRequest] = useState({ title: '', deliveryAddress: '', deliveryDate: '', notes: '' });
  const [items, setItems] = useState([{ ...blankItem }]);
  const [lineError, setLineError] = useState('');

  useEffect(() => {
    if (focusOnOpen) businessName.current?.focus();
  }, [focusOnOpen]);

  const setBusinessField = (field: string) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setBusiness(previous => ({ ...previous, [field]: event.target.value }));
  const setRequestField = (field: string) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setRequest(previous => ({ ...previous, [field]: event.target.value }));

  const updateItem = (index: number, field: keyof WalkinLine) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setItems(previous => previous.map((item, at) => at === index ? { ...item, [field]: event.target.value } : item));
  const removeItem = (index: number) => setItems(previous => previous.length === 1 ? [{ ...blankItem }] : previous.filter((_, at) => at !== index));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const { lines, error } = walkinLines(items);
    setLineError(error ?? '');
    if (error) return;
    void action.perform(async () => {
      const { data } = await call<{ _id: string }>('/admin/requests/walk-in', 'POST', {
        business,
        request: {
          title: request.title, deliveryAddress: request.deliveryAddress,
          ...(request.deliveryDate && { deliveryDate: request.deliveryDate }),
          ...(request.notes && { notes: request.notes }),
          ...(lines.length && { items: lines }),
        },
      });
      router.push(requestHref?.(data._id) ?? `${routes.businessOperations}/requests/${encodeURIComponent(data._id)}`);
    }, 'Walk-in order created. Opening the request…');
  }

  return <form id={id} className={`${panel} mb-5 space-y-4`} onSubmit={submit} aria-labelledby="walkin-order-heading">
    <div className="flex items-start justify-between gap-3">
      <h2 id="walkin-order-heading" className="text-lg font-semibold">New walk-in order</h2>
      {onClose && <button type="button" className={buttonClass} onClick={onClose} aria-label="Close walk-in order form"><PiX aria-hidden /></button>}
    </div>
    <p className="text-sm text-gray-600">Only the business name, request title and delivery address are required — capture contact details whenever you have them. Product lines are optional: leave them blank to add lines on the request page. The request then runs the standard sourcing → quotation → payment pipeline, and the business can register later.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Business name *"><input ref={businessName} className={inputClass} required maxLength={160} value={business.registeredName} onChange={setBusinessField('registeredName')} /></Field>
      <Field label="Contact person"><input className={inputClass} maxLength={140} value={business.contactName} onChange={setBusinessField('contactName')} /></Field>
      <Field label="Business email"><input className={inputClass} type="email" maxLength={254} value={business.email} onChange={setBusinessField('email')} /></Field>
      <Field label="Phone"><input className={inputClass} maxLength={40} value={business.phone} onChange={setBusinessField('phone')} /></Field>
      <Field label="Business address"><input className={inputClass} maxLength={400} value={business.address} onChange={setBusinessField('address')} /></Field>
      <Field label="City"><input className={inputClass} maxLength={100} value={business.city} onChange={setBusinessField('city')} /></Field>
      <Field label="State"><input className={inputClass} maxLength={100} value={business.state} onChange={setBusinessField('state')} /></Field>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Request title *"><input className={inputClass} required maxLength={160} value={request.title} onChange={setRequestField('title')} /></Field>
      <Field label="Delivery address *"><input className={inputClass} required maxLength={1000} value={request.deliveryAddress} onChange={setRequestField('deliveryAddress')} /></Field>
      <Field label="Requested delivery date"><input className={inputClass} type="date" value={request.deliveryDate} onChange={setRequestField('deliveryDate')} /></Field>
      <Field label="Notes"><input className={inputClass} maxLength={3000} value={request.notes} onChange={setRequestField('notes')} /></Field>
    </div>
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Requested products</legend>
      {items.map((item, index) => <div key={index} className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-[minmax(0,2fr)_80px_90px_110px_110px_auto] [&>input]:min-w-0">
        <input className={inputClass} aria-label={`Product name, line ${index + 1}`} placeholder="Product name" maxLength={200} value={item.name} onChange={updateItem(index, 'name')} />
        <input className={inputClass} aria-label={`Quantity, line ${index + 1}`} type="number" inputMode="numeric" min="1" max="100000" step="1" placeholder="Qty" value={item.quantity} onChange={updateItem(index, 'quantity')} />
        <input className={inputClass} aria-label={`Unit, line ${index + 1}`} placeholder="Unit" maxLength={40} value={item.unit} onChange={updateItem(index, 'unit')} />
        <input className={inputClass} aria-label={`Size, line ${index + 1}`} placeholder="Size" maxLength={40} value={item.size} onChange={updateItem(index, 'size')} />
        <input className={inputClass} aria-label={`Packaging, line ${index + 1}`} placeholder="Packaging" maxLength={80} value={item.packaging} onChange={updateItem(index, 'packaging')} />
        <button type="button" className={buttonClass} aria-label={`Remove product line ${index + 1}`} onClick={() => removeItem(index)}><PiTrash aria-hidden /></button>
      </div>)}
      <button type="button" className={buttonClass} onClick={() => setItems(previous => [...previous, { ...blankItem }])}>
        <PiPlus aria-hidden /> Add product line
      </button>
    </fieldset>
    <Feedback error={lineError || action.failure} />
    {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
    <button type="submit" className={primary} disabled={action.working}>
      {action.working ? 'Creating…' : 'Create walk-in order'}
    </button>
  </form>;
}
