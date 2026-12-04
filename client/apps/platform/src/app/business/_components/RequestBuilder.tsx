'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useProcurement } from '@/context/ProcurementContext';
import { useRouter } from 'next/navigation';
import { BusinessField, Notice, fieldClass, panel, quietButton } from './BusinessUI';
import { businessFetch, errorMessage, jsonOptions, requestHref, requestPath } from './business-api';
import { businessLabel, type Organization, type ProcurementRequest, type RequestItem } from './business-types';
import ProcurementItems, { type EditorItem } from './ProcurementItems';
import RequestAttachments from './RequestAttachments';
import type { ScannedLine } from './ScanMatchReview';
import { RequestReview, RequestDelivery } from './RequestBuilderSections';

let nextItem = 0;
const toEditor = (item: RequestItem): EditorItem => ({ ...item, editorKey: item._id || `line-${++nextItem}` });
const field = (form: FormData, key: string) => String(form.get(key) || '').trim();

export default function RequestBuilder({ organization, initial, onRefresh }: { organization: Organization; initial?: ProcurementRequest; onRefresh?: () => void }) {
  const router = useRouter();
  const procurement = useProcurement();
  const [importedIds, setImportedIds] = useState<string[]>([]);
  const staged = procurement.organization?._id === organization._id ? procurement.items : [];
  const available = staged.filter(item => !importedIds.includes(item.stagingId));
  const [items, setItems] = useState(() => (initial?.items || []).map(toEditor));
  const [draft, setDraft] = useState(initial);
  const [title, setTitle] = useState(initial?.title || '');
  const [address, setAddress] = useState(initial?.deliveryAddress ?? organization.address ?? '');
  const [busy, setBusy] = useState(false);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<ScannedLine[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState<{ message: string; error?: boolean; scanReview?: boolean }>();
  const [recurrence, setRecurrence] = useState<string>(initial?.recurrence?.frequency || '');
  const [isTemplate, setIsTemplate] = useState(Boolean(initial?.isTemplate));
  const canSubmit = organization.status === 'approved' && !isTemplate;
  const productCount = items.filter(item => item.name.trim()).length;
  const attachmentCount = draft?.attachments?.length ?? 0;

  function addItems(newItems: RequestItem[]) {
    setItems(current => [...current, ...newItems.map(toEditor)].slice(0, 200));
  }

  function payloadFor(element: HTMLFormElement) {
    const form = new FormData(element);
    const text = (key: string) => field(form, key);
    return {
      title: text('title'), purpose: text('purpose'), deliveryAddress: text('deliveryAddress'),
      deliveryDate: text('deliveryDate'), eventDate: text('eventDate'), notes: text('notes'),
      guests: text('guests') ? Number(text('guests')) : null, budget: text('budget') ? Number(text('budget')) : null,
      packagingRequirements: text('packagingRequirements'), substitutionPreference: text('substitutionPreference'),
      allowPartial: form.has('allowPartial'), isTemplate,
      recurrence: recurrence ? { frequency: recurrence, startDate: text('startDate') } : null,
      items: items.map(({ editorKey: _key, _id: _id, stagingId: _staged, ...item }) => ({
        ...item, name: item.name.trim(), brand: item.brand || '', size: item.size || '', packaging: item.packaging || '',
        specifications: item.specifications || '', unit: item.unit || 'unit',
      })),
    };
  }

  async function ensureDraft() {
    if (draft) return draft;
    const form = formRef.current;
    if (!form) throw new Error('The request form is unavailable.');
    if (!title.trim()) {
      form.querySelector<HTMLInputElement>('#request-title')?.focus();
      throw new Error('Enter a request title before adding a file.');
    }
    const saved = await businessFetch<ProcurementRequest>(requestPath(organization._id), jsonOptions('POST', { title: title.trim() }));
    setDraft(saved);
    return saved;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || attachmentBusy) return;
    const intent = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const submit = intent === 'submit';
    if ((submit || intent === 'shop') && suggestions.length) {
      event.currentTarget.querySelector<HTMLElement>('#scan-review-heading')?.focus();
      setMessage({ message: 'Add the scanned products or choose to keep only the attachments before continuing.', error: true, scanReview: true });
      return;
    }
    const payload = payloadFor(event.currentTarget);
    if (!payload.title) {
      event.currentTarget.querySelector<HTMLInputElement>('#request-title')?.focus();
      setMessage({ message: 'Enter a request title.', error: true });
      return;
    }
    if (payload.items.some(item => !item.name)) {
      event.currentTarget.querySelector<HTMLElement>('#procurement-products')?.focus();
      setMessage({ message: 'Name or remove each custom product before saving.', error: true });
      return;
    }
    if (submit && !canSubmit) return;
    if (submit && (!payload.deliveryAddress || (!payload.items.length && !attachmentCount))) {
      const target = !payload.items.length && !attachmentCount ? '#procurement-products' : '#request-address';
      event.currentTarget.querySelector<HTMLElement>(target)?.focus();
      setMessage({
        message: target === '#procurement-products'
          ? 'Add a product or upload a purchasing list before submitting.'
          : 'Enter a delivery address before submitting.',
        error: true,
      });
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      const path = requestPath(organization._id, draft?._id);
      const saved = await businessFetch<ProcurementRequest>(path, jsonOptions(draft ? 'PATCH' : 'POST', payload));
      setDraft(saved);
      if (procurement.organization?._id === organization._id && importedIds.length) {
        procurement.clearItems(importedIds);
        setImportedIds([]);
      }
      if (intent === 'shop') {
        router.push('/shop');
        return;
      }
      if (submit) {
        await businessFetch(`${requestPath(organization._id, saved._id)}/submit`, { method: 'POST' });
        if (initial) onRefresh?.();
        else router.replace(requestHref(organization._id, saved._id));
      } else {
        setMessage({ message: isTemplate ? 'Procurement list saved.' : 'Draft saved.' });
        if (!initial && !suggestions.length) router.replace(requestHref(organization._id, saved._id), { scroll: false });
      }
    } catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
    finally { setBusy(false); }
  }

  return <div className="space-y-5">
    {organization.status !== 'approved' && <Notice message={`Business status: ${businessLabel(organization.status)}. You can save drafts and submit them once your business is approved.`} />}
    <form ref={formRef} className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem]" onSubmit={save}
      onInvalid={event => {
        const details = event.target instanceof Element ? event.target.closest('details') : null;
        if (details) details.open = true;
      }}>
      <div className="grid min-w-0 gap-4">
        <section aria-labelledby="request-details-heading" className={panel}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="request-details-heading" className="text-lg font-semibold">Request details</h2>
            <a href="#request-review-heading" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#b20202] underline-offset-4 hover:underline lg:hidden">Review request</a>
          </div>
          <p id="request-title-help" className="mb-4 mt-1 text-sm text-zinc-600">Give this request a name you can easily find later.</p>
          <BusinessField id="request-title" className={`${fieldClass} scroll-mt-36`} label="Request title" name="title" value={title} onChange={event => setTitle(event.target.value)}
            aria-describedby="request-title-help" maxLength={160} required placeholder="e.g. December bar restock" />
        </section>
        <ProcurementItems items={items} add={item => addItems([item])} setItems={setItems} busy={busy || attachmentBusy}>
          {available.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-100 bg-red-50 p-3">
            <p className="text-sm text-zinc-800">{available.length} {available.length === 1 ? 'product is' : 'products are'} ready to import from your procurement list.</p>
            <button type="button" className={quietButton} disabled={busy || attachmentBusy || items.length >= 200} onClick={() => {
              const incoming = available.slice(0, 200 - items.length);
              addItems(incoming);
              setImportedIds(ids => [...ids, ...incoming.map(item => item.stagingId)]);
            }}>Import products</button>
          </div>}
        </ProcurementItems>
        <RequestAttachments organizationId={organization._id} draft={draft} ensureDraft={ensureDraft} onBusy={setAttachmentBusy} suggestions={suggestions} setSuggestions={setSuggestions}
          onAttach={attachment => setDraft(current => current ? { ...current, attachments: [...(current.attachments || []), attachment] } : current)}
          onRemove={id => setDraft(current => current ? { ...current, attachments: current.attachments?.filter(file => file._id !== id) } : current)}
          onAddItems={addItems} disabled={busy} remainingItems={200 - items.length} />
        <RequestDelivery initial={initial} address={address} setAddress={setAddress} locations={organization.deliveryLocations}
          recurrence={recurrence} setRecurrence={setRecurrence} />
      </div>
      <RequestReview productCount={productCount} attachmentCount={attachmentCount} pendingScanCount={suggestions.length} hasTitle={Boolean(title.trim())}
        hasAddress={Boolean(address.trim())} canSubmit={canSubmit} isTemplate={isTemplate} setIsTemplate={setIsTemplate}
        busy={busy} attachmentBusy={attachmentBusy} message={message?.scanReview && !suggestions.length ? undefined : message} />
    </form>
  </div>;
}
