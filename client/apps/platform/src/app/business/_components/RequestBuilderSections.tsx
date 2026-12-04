import { PiCaretDown, PiCheck, PiCircle } from 'react-icons/pi';
import { BusinessArea, BusinessField, BusinessSelect, Notice, businessButton, fieldClass, panel, quietButton } from './BusinessUI';
import type { ProcurementRequest } from './business-types';

const dateValue = (value?: string) => value?.slice(0, 10);
const headingLink = 'rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]';

export function RequestDelivery({ initial, address, setAddress, locations, recurrence, setRecurrence }: {
  initial?: ProcurementRequest;
  address: string;
  setAddress: (address: string) => void;
  locations?: string[];
  recurrence: string;
  setRecurrence: (frequency: string) => void;
}) {
  return <section aria-labelledby="request-delivery-heading" className={panel}>
    <h2 id="request-delivery-heading" className="text-lg font-semibold">Delivery</h2>
    <p className="mb-4 mt-1 text-sm text-zinc-600">Tell us where and when you need the order.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {!!locations?.length && <div className="sm:col-span-2">
        <BusinessSelect label="Use a saved delivery location" value="" onChange={event => setAddress(event.target.value)}>
          <option value="" disabled>Choose a location</option>
          {locations.map(location => <option key={location}>{location}</option>)}
        </BusinessSelect>
      </div>}
      <div className="min-w-0 sm:col-span-2">
        <BusinessArea label="Delivery address" id="request-address" name="deliveryAddress" className={`${fieldClass} scroll-mt-36`}
          value={address} onChange={event => setAddress(event.target.value)} maxLength={1000} autoComplete="street-address"
          aria-describedby="request-address-help" />
        <p id="request-address-help" className="mt-1 text-sm text-zinc-600">Required when you request a quote.</p>
      </div>
      <BusinessField label="Requested delivery date (optional)" name="deliveryDate" type="date" defaultValue={dateValue(initial?.deliveryDate)} />
    </div>
    <details className="group mt-5 border-t border-zinc-200">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-sm text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#b20202] [&::-webkit-details-marker]:hidden">
        Purchasing preferences <PiCaretDown aria-hidden className="group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 pb-1 pt-2 sm:grid-cols-2">
        <BusinessField label="Purpose (optional)" name="purpose" defaultValue={initial?.purpose} maxLength={240} />
        <BusinessField label="Event date (optional)" name="eventDate" type="date" defaultValue={dateValue(initial?.eventDate)} />
        <BusinessField label="Number of guests (optional)" name="guests" type="number" min={0} step={1} max={1e10} defaultValue={initial?.guests} />
        <BusinessField label="Budget in ₦ (optional)" name="budget" type="number" min={0} step="0.01" max={1e10} defaultValue={initial?.budget} />
        <BusinessArea label="Special packaging (optional)" name="packagingRequirements" defaultValue={initial?.packagingRequirements} maxLength={1000} />
        <BusinessArea label="Substitution preferences (optional)" name="substitutionPreference" defaultValue={initial?.substitutionPreference} maxLength={240} />
        <div className="sm:col-span-2"><BusinessArea label="Additional instructions (optional)" name="notes" defaultValue={initial?.notes} maxLength={3000} /></div>
        <BusinessSelect label="Recurring supply" value={recurrence} onChange={event => setRecurrence(event.target.value)}>
          <option value="">One-time request</option><option value="weekly">Weekly</option><option value="fortnightly">Every two weeks</option><option value="monthly">Monthly</option>
        </BusinessSelect>
        {recurrence && <BusinessField label="Recurring supply start date" name="startDate" type="date" defaultValue={dateValue(initial?.recurrence?.startDate)} required />}
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="allowPartial" defaultChecked={initial?.allowPartial} /> Allow partial fulfilment</label>
      </div>
    </details>
  </section>;
}

export function RequestReview({ productCount, attachmentCount, pendingScanCount, hasTitle, hasAddress, canSubmit, isTemplate, setIsTemplate, busy, attachmentBusy, message }: {
  productCount: number;
  attachmentCount: number;
  pendingScanCount: number;
  hasTitle: boolean;
  hasAddress: boolean;
  canSubmit: boolean;
  isTemplate: boolean;
  setIsTemplate: (enabled: boolean) => void;
  busy: boolean;
  attachmentBusy: boolean;
  message?: { message: string; error?: boolean };
}) {
  const checks = [
    { name: 'Request title', target: '#request-title', done: hasTitle },
    { name: 'Products or purchasing list', target: '#procurement-products', done: productCount > 0 || attachmentCount > 0 },
    { name: 'Delivery address', target: '#request-address', done: hasAddress },
  ];
  const working = busy || attachmentBusy;

  return <aside aria-labelledby="request-review-heading" className={`${panel} min-w-0 lg:sticky lg:top-32`}>
    <h2 id="request-review-heading" tabIndex={-1} className="scroll-mt-36 text-lg font-semibold">Request summary</h2>
    <dl className="my-3 divide-y divide-zinc-100 border-y border-zinc-200 text-sm">
      <div className="flex justify-between gap-2 py-2.5"><dt>Product lines</dt><dd className="font-semibold tabular-nums">{productCount}</dd></div>
      <div className="flex justify-between gap-2 py-2.5"><dt>Attachments</dt><dd className="font-semibold tabular-nums">{attachmentCount}</dd></div>
    </dl>
    {pendingScanCount > 0 && <a href="#scan-review-heading" className={`mb-3 inline-block bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ${headingLink}`}>
      Review {pendingScanCount} scanned {pendingScanCount === 1 ? 'product' : 'products'}
    </a>}
    {!isTemplate && <ul className="mb-4 grid gap-1 text-sm">
      {checks.map(({ name, target, done }) => <li key={target} className="flex items-center gap-2">
        {done ? <PiCheck aria-hidden className="shrink-0 text-green-700" /> : <PiCircle aria-hidden className="shrink-0 text-zinc-500" />}
        <a href={target} className={`py-1 ${headingLink}`} aria-label={`${name}, ${done ? 'complete' : 'required for a quote'}`}>{name}</a>
      </li>)}
    </ul>}
    <label className="mb-3 flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={isTemplate} disabled={working} onChange={event => setIsTemplate(event.target.checked)} /> Save as a reusable procurement list
    </label>
    {message && <div className="mb-3"><Notice {...message} /></div>}
    <div className="grid gap-2">
      <button type="submit" value="draft" className={isTemplate ? businessButton : quietButton} disabled={working}>{isTemplate ? 'Save procurement list' : 'Save draft'}</button>
      <button type="submit" value="shop" className={quietButton} disabled={working}>Save and continue shopping</button>
      {!isTemplate && <button type="submit" value="submit" className={businessButton} disabled={working || !canSubmit}>Request Best Price</button>}
    </div>
    <p className="mt-3 text-xs leading-relaxed text-zinc-600">{isTemplate
      ? 'Reuse this list when you create another request.'
      : canSubmit ? 'Our procurement team reviews your request and prepares a quote.' : 'You can request a quote once your business is approved.'}</p>
    {working && <p role="status" className="mt-2 text-sm">{busy ? 'Saving request…' : 'Updating attachments…'}</p>}
  </aside>;
}
