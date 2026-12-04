'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PiArrowRight, PiCheckCircle, PiShieldCheck } from 'react-icons/pi';
import { useAuth } from '@/context/AuthContext';
import { businessFetch, createHref, dashboardPath, errorMessage, jsonOptions, organizationPath } from './business-api';
import { businessLabel, editOrganization, writeRequests, type Organization } from './business-types';
import { BusinessArea, BusinessField, BusinessHeading, BusinessLink, BusinessSelect, Notice, businessButton, panel, quietButton } from './BusinessUI';
import OrganizationDocuments from './OrganizationDocuments';
import { useBusinessData } from './useBusinessData';

const categories = ['Hotels and resorts', 'Restaurants', 'Bars and lounges', 'Nightclubs', 'Event planners', 'Wedding planners', 'Catering companies', 'Corporate organisations', 'Supermarkets', 'Beverage retailers', 'Private clubs', 'Other businesses'];
const splitList = (value: string) => value.split(/\n|,/).map(item => item.trim()).filter(Boolean);
const field = (form: FormData, key: string) => String(form.get(key) || '').trim();

export default function BusinessApplication() {
  const query = useSearchParams();
  const organizationId = query.get('organization');
  const account = useBusinessData<Organization>(organizationId ? organizationPath(organizationId) : null);
  return <div className="mx-auto max-w-6xl">
    <BusinessHeading title={organizationId ? 'Your business application' : 'Register your business'} description="Create a free business account to request trade quotes and source beverages for your venue, shop or event." />
    {account.loading && <div role="status" className={`${panel} max-w-3xl space-y-4`}>
      <span className="sr-only">Loading application…</span>
      <div aria-hidden className="h-6 w-44 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
      <div aria-hidden className="h-12 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
    </div>}
    {account.error && <div className="space-y-3"><Notice error message={account.error} /><button type="button" className={quietButton} onClick={account.reload}>Retry</button></div>}
    {account.data && !editOrganization(account.data) && <ApplicationStatus organization={account.data} />}
    {(!organizationId || (account.data && editOrganization(account.data))) && <ApplicationForm key={organizationId || 'new'} initial={account.data} />}
  </div>;
}

function ApplicationStatus({ organization }: { organization: Organization }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const awaitingReview = ['pending_verification', 'under_review'].includes(organization.status);
  const canPrepare = writeRequests(organization) && (awaitingReview || organization.status === 'approved');
  const status = organization.status;
  useEffect(() => { heading.current?.focus(); }, [status]);
  return <section className="max-w-3xl rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
    {awaitingReview && <PiCheckCircle aria-hidden className="mb-3 size-8 text-zinc-700" />}
    <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">{awaitingReview ? 'Application submitted' : businessLabel(organization.status)}</h2>
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="text-sm font-semibold">{organization.registeredName}</p>
      {awaitingReview && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">{businessLabel(status)}</span>}
    </div>
    {awaitingReview && <p className="mt-3 max-w-xl leading-6 text-zinc-600">Our team will review your business details. You can prepare a draft with the drinks, quantities and delivery details you need while you wait. You’ll be able to submit it after approval.</p>}
    {organization.reviewNote && <div className="mt-3"><Notice message={organization.reviewNote} /></div>}
    <div className="mt-5 flex flex-wrap gap-3">
      {canPrepare && <BusinessLink href={createHref(organization._id)}>{awaitingReview ? 'Prepare a quote request' : 'Request a bulk quote'} <PiArrowRight aria-hidden /></BusinessLink>}
      <BusinessLink href={dashboardPath(organization._id)} tone={canPrepare ? 'quiet' : 'default'}>View business dashboard</BusinessLink>
    </div>
  </section>;
}

function ApplicationForm({ initial }: { initial?: Organization }) {
  const router = useRouter();
  const { user } = useAuth();
  const [organization, setOrganization] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [documentsBusy, setDocumentsBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [submitted, setSubmitted] = useState<Organization>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || documentsBusy) return;
    const submit = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'submit';
    const form = new FormData(event.currentTarget);
    const text = (key: string) => field(form, key);
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const payload = {
        registeredName: text('registeredName'), tradingName: text('tradingName'), category: text('category'),
        contactName: text('contactName'), email: text('email'), phone: text('phone'),
        address: text('address'), state: text('state'), city: text('city'),
        deliveryLocations: splitList(text('deliveryLocations')), branchCount: Number(text('branchCount') || 1),
        monthlySpend: text('monthlySpend') ? Number(text('monthlySpend')) : null,
        beverageCategories: splitList(text('beverageCategories')), cacNumber: text('cacNumber'),
        requirements: text('requirements'),
      };
      const path = organization ? organizationPath(organization._id) : '/organizations';
      const updated = await businessFetch<Organization>(path, jsonOptions(organization ? 'PATCH' : 'POST', payload));
      setOrganization(updated);
      if (submit) {
        const result = await businessFetch<Organization>(`${organizationPath(updated._id)}/submit`, { method: 'POST' });
        setSubmitted(result);
        router.replace(`/business/register?organization=${encodeURIComponent(updated._id)}`, { scroll: false });
      } else {
        router.replace(`/business/register?organization=${encodeURIComponent(updated._id)}`, { scroll: false });
        setSaved('Application draft saved. You can now add verification documents.');
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  if (submitted) return <ApplicationStatus organization={submitted} />;

  return <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
    <aside className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 sm:p-5 lg:sticky lg:top-24 lg:order-last">
      <h2 className="flex items-center gap-2 text-base font-semibold"><PiShieldCheck aria-hidden className="size-5 text-[#b20202]" /> What happens next</h2>
      <ol className="mt-4 list-decimal space-y-3 ps-5 text-sm leading-6 text-zinc-600">
        <li>Add your business details. Save a draft if you want to attach verification documents.</li>
        <li>Submit the application for review and track its status in your dashboard.</li>
        <li>Prepare a drink list while you wait. Send it for a quote once your account is approved.</li>
      </ol>
    </aside>
    <div className="min-w-0 space-y-5">
      {organization?.reviewNote && <Notice message={organization.reviewNote} />}
      {error && <Notice error message={error} />}
      {saved && <Notice message={saved} />}
      <form id="business-application" className={`${panel} grid gap-5 sm:grid-cols-2`} onSubmit={save}>
        <h2 className="col-span-full text-lg font-semibold">Business profile</h2>
        <BusinessField label="Registered business name" name="registeredName" required maxLength={160} defaultValue={initial?.registeredName} autoComplete="organization" />
        <BusinessField label="Trading name (optional)" name="tradingName" maxLength={160} defaultValue={initial?.tradingName} />
        <BusinessSelect label="Business category" name="category" required defaultValue={initial?.category || ''}>
          <option value="" disabled>Choose a category</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </BusinessSelect>
        <BusinessField label="CAC registration number (optional)" name="cacNumber" defaultValue={initial?.cacNumber} maxLength={80} />
        <h2 className="col-span-full border-t border-zinc-200 pt-5 text-lg font-semibold">Contact and delivery</h2>
        <BusinessField label="Contact person" name="contactName" required defaultValue={initial?.contactName || user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(' ')} maxLength={140} autoComplete="name" />
        <BusinessField label="Business email" name="email" type="email" required defaultValue={initial?.email || user?.email} maxLength={254} autoComplete="email" />
        <BusinessField label="Phone" name="phone" type="tel" required defaultValue={initial?.phone || user?.phoneNumber || user?.phone} maxLength={40} autoComplete="tel" />
        <BusinessField label="Business address" name="address" required maxLength={400} defaultValue={initial?.address} autoComplete="street-address" />
        <BusinessField label="State" name="state" required defaultValue={initial?.state} maxLength={100} autoComplete="address-level1" />
        <BusinessField label="City" name="city" required defaultValue={initial?.city} maxLength={100} autoComplete="address-level2" />
        <BusinessArea label="Delivery locations (one per line)" name="deliveryLocations" defaultValue={initial?.deliveryLocations?.join('\n')} maxLength={3000} />
        <details className="col-span-full border-t border-zinc-200 pt-5" open={Boolean(initial?.monthlySpend || initial?.beverageCategories?.length || initial?.requirements || (initial?.branchCount || 0) > 1)}>
          <summary className="cursor-pointer text-base font-semibold">Purchasing preferences (optional)</summary>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <BusinessField label="Number of branches" name="branchCount" type="number" min={1} max={100000} defaultValue={initial?.branchCount || 1} />
            <BusinessField label="Estimated monthly drinks spend in ₦ (optional)" name="monthlySpend" type="number" min={0} step="0.01" defaultValue={initial?.monthlySpend} />
            <BusinessArea label="Preferred beverage categories (comma separated)" name="beverageCategories" defaultValue={initial?.beverageCategories?.join(', ')} maxLength={1000} />
            <div className="col-span-full"><BusinessArea label="Additional requirements (optional)" name="requirements" defaultValue={initial?.requirements} maxLength={2000} /></div>
          </div>
        </details>
      </form>
      {organization && <OrganizationDocuments organization={organization} onChange={setOrganization} onBusy={setDocumentsBusy} disabled={busy} />}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 sm:p-4 lg:sticky lg:bottom-0 lg:z-10">
        {!organization && <p className="text-sm text-zinc-600">Save a draft to attach verification documents before submitting.</p>}
        <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap">
          <button type="submit" form="business-application" value="draft" formNoValidate disabled={busy || documentsBusy} className={quietButton}>Save draft</button>
          <button type="submit" form="business-application" value="submit" disabled={busy || documentsBusy} className={businessButton}>{busy ? 'Saving…' : 'Submit application'}</button>
        </div>
      </div>
    </div>
  </div>;
}
