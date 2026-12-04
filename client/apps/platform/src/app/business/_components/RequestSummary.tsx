'use client';

import ProcurementThumbnail from './ProcurementThumbnail';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BusinessLink, Notice, panel, quietButton } from './BusinessUI';
import { businessFetch, downloadBusinessFile, errorMessage, jsonOptions, requestHref, requestPath } from './business-api';
import { nameCase } from './business-types';
import { businessDate, businessLabel, naira, writeRequests, type Organization, type ProcurementRequest } from './business-types';
import BusinessQuotes from './BusinessQuotes';

export default function RequestSummary({ organization, request, onRefresh }: { organization: Organization; request: ProcurementRequest; onRefresh: () => void }) {
  const router = useRouter();
  const path = requestPath(organization._id, request._id);
  const [message, setMessage] = useState<{ message: string; error?: boolean }>();
  const [busy, setBusy] = useState(false);
  // Order progress strip — visible once payment is confirmed.
  const stripStages = ['Confirmed', 'Preparing', 'Ready', 'On the way', 'Delivered'];
  const fulfilmentIndex = request.status === 'partially_delivered' ? 3
    : request.status === 'completed' ? 4
      : ['payment_confirmed', 'procurement_in_progress', 'ready_for_dispatch', 'out_for_delivery', 'delivered']
        .indexOf(request.status);

  async function duplicate(isTemplate: boolean) {
    setBusy(true);
    setMessage(undefined);
    try {
      const saved = await businessFetch<ProcurementRequest>(`${path}/duplicate`, jsonOptions('POST', { isTemplate }));
      router.push(requestHref(organization._id, saved._id));
    } catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
    finally { setBusy(false); }
  }

  return <>
    {message && <Notice {...message} />}
    <BusinessQuotes organization={organization} requestId={request._id} onRefresh={onRefresh} />
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <section className={panel}>
        <h2 className="mb-3 text-lg font-semibold">Requested items</h2>
        {request.items.length ? <ul className="divide-y divide-neutral-200">
          {request.items.map((item, index) => item.lineType === 'section' || item.lineType === 'note'
            ? <li key={item._id || index} className={`whitespace-pre-wrap break-words py-3 ${item.lineType === 'section' ? 'font-semibold' : 'text-sm italic text-neutral-600'}`}>{item.name}</li>
            : <li key={item._id || index} className="flex items-start gap-3 py-3">
            <ProcurementThumbnail src={item.image} name={item.name} />
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{nameCase(item.name)}</p>
              <p className="text-sm">{item.quantity} {item.unit}</p>
              <p className="mt-1 break-words text-sm text-neutral-600">{[item.brand, item.size, item.packaging, item.allowAlternatives && 'Alternatives accepted for review'].filter(Boolean).join(' · ')}</p>
              {item.specifications && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{item.specifications}</p>}
            </div>
          </li>)}
        </ul> : <p className="text-sm text-neutral-600">The list is provided in the request attachments.</p>}
        {Boolean(request.attachments?.length) && <ul className="space-y-2 pt-3">{request.attachments?.map(file => <li key={file._id}>
          <button type="button" className="break-all text-left font-semibold text-[#b20202] underline underline-offset-4" onClick={async () => {
            try { await downloadBusinessFile(`${path}/attachments/${file._id}`, file.name); }
            catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
          }}>Download {file.name}</button>
        </li>)}</ul>}
      </section>
      <section className={panel}>
        <h2 className="mb-3 text-lg font-semibold">Delivery and sourcing brief</h2>
        <dl className="grid gap-3 text-sm">
          <div><dt className="font-semibold">Address</dt><dd className="whitespace-pre-wrap break-words">{request.deliveryAddress || '—'}</dd></div>
          <div><dt className="font-semibold">Requested delivery</dt><dd>{businessDate(request.deliveryDate)}</dd></div>
          {request.eventDate && <div><dt className="font-semibold">Event date</dt><dd>{businessDate(request.eventDate)}</dd></div>}
          {request.guests != null && <div><dt className="font-semibold">Guests</dt><dd>{request.guests}</dd></div>}
          {request.budget != null && <div><dt className="font-semibold">Budget</dt><dd>{naira.format(request.budget)}</dd></div>}
          {request.purpose && <div><dt className="font-semibold">Purpose</dt><dd>{request.purpose}</dd></div>}
          {request.recurrence && <div><dt className="font-semibold">Recurring supply</dt><dd>{businessLabel(request.recurrence.frequency)}, from {businessDate(request.recurrence.startDate)}</dd></div>}
          {request.packagingRequirements && <div><dt className="font-semibold">Packaging</dt><dd className="break-words">{request.packagingRequirements}</dd></div>}
          {request.substitutionPreference && <div><dt className="font-semibold">Substitutions</dt><dd className="break-words">{request.substitutionPreference}</dd></div>}
          {request.notes && <div><dt className="font-semibold">Instructions</dt><dd className="whitespace-pre-wrap break-words">{request.notes}</dd></div>}
        </dl>
      </section>
    </div>
    {Boolean(request.statusHistory?.length) && <section id="request-progress" className={`${panel} scroll-mt-24`}>
      <h2 className="mb-3 text-lg font-semibold">Fulfilment timeline</h2>
      {fulfilmentIndex >= 0 && <ol className="mb-4 flex flex-wrap items-center gap-1.5" aria-label="Order progress">
        {stripStages.map(([caption], index) => {
          const done = index < fulfilmentIndex;
          const active = index === fulfilmentIndex && request.status !== 'completed';
          return <li key={caption} className={`rounded-full px-3 py-1 text-xs font-semibold ${done ? 'bg-[#b20202] text-white'
            : active ? 'border border-[#b20202] text-[#b20202]'
              : 'border border-zinc-200 text-zinc-500'}`}
          aria-current={active ? 'step' : undefined}>{done && '✓ '}{caption}</li>;
        })}
      </ol>}
      <ol className="divide-y divide-neutral-200">
        {[...(request.statusHistory || [])].reverse().map((entry, index) => <li key={index} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span className="font-semibold">{businessLabel(entry.status)}</span><span>{businessDate(entry.at || entry.createdAt)}</span></li>)}
      </ol>
    </section>}
    <div className="flex flex-wrap gap-3">
      {writeRequests(organization) && <>
        <button type="button" className={quietButton} disabled={busy} onClick={() => duplicate(false)}>Repeat request</button>
        <button type="button" className={quietButton} disabled={busy} onClick={() => duplicate(true)}>Save as procurement list</button>
      </>}
      <BusinessLink href="/contact" tone="quiet">Contact DrinksHarbour</BusinessLink>
    </div>
  </>;
}
