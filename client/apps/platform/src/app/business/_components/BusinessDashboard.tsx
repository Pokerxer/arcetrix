'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { BusinessHeading, BusinessLink, BusinessSelect, Notice, businessButton, panel, quietButton } from './BusinessUI';
import { businessFetch, dashboardPath, errorMessage, jsonOptions, organizationPath } from './business-api';
import { type Organization } from './business-types';
import { useBusinessData } from './useBusinessData';
import OrganizationDashboard from './OrganizationDashboard';

export default function BusinessDashboard() {
  const router = useRouter();
  const query = useSearchParams();
  const orgId = query.get('organization');
  const invitation = query.get('invitation');
  const accounts = useBusinessData<Organization[]>('/organizations');
  const [inviteError, setInviteError] = useState('');
  const [accepting, setAccepting] = useState(false);
  const organization = orgId ? accounts.data?.find(org => org._id === orgId) : accounts.data?.[0];

  async function acceptInvitation() {
    if (!orgId || !invitation) return;
    setAccepting(true);
    setInviteError('');
    try {
      await businessFetch(`${organizationPath(orgId)}/team/invitations/accept`, jsonOptions('POST', { token: invitation }));
      accounts.reload();
      router.replace(dashboardPath(orgId));
    } catch (cause) { setInviteError(errorMessage(cause)); }
    finally { setAccepting(false); }
  }

  return <>
    <BusinessHeading title="Business dashboard" back="/business" backLabel="DrinksHarbour Business" />
    {invitation && orgId && <section className={`${panel} mb-5 space-y-3`}>
      <h2 className="text-lg font-semibold">Business team invitation</h2>
      <p>Accept using the same email address that received the invitation.</p>
      {inviteError && <Notice error message={inviteError} />}
      <button type="button" disabled={accepting} className={businessButton} onClick={acceptInvitation}>{accepting ? 'Accepting…' : 'Accept invitation'}</button>
    </section>}
    {accounts.loading && <div role="status" className="space-y-3">
      <span className="sr-only">Loading your organisations…</span>
      <div aria-hidden className="h-24 rounded-lg border border-zinc-200 bg-zinc-100 motion-safe:animate-pulse" />
      <div aria-hidden className="grid grid-cols-2 gap-2 md:grid-cols-4">{[0, 1, 2, 3].map(index => <div key={index} className="h-12 rounded-lg border border-zinc-200 bg-zinc-100 motion-safe:animate-pulse" />)}</div>
    </div>}
    {accounts.error && <div className="space-y-3"><Notice error message={accounts.error} /><button type="button" className={quietButton} onClick={accounts.reload}>Retry</button></div>}
    {orgId && !invitation && Boolean(accounts.data?.length) && !organization && <section className={`${panel} space-y-3`}>
      <Notice error message="This organisation is unavailable to your account." />
      <BusinessLink href="/business/dashboard" tone="quiet">View your organisations</BusinessLink>
    </section>}
    {!invitation && accounts.data?.length === 0 && <section className={`${panel} space-y-4`}>
      <h2 className="text-xl font-semibold">Register your first organisation</h2>
      <p>Register for free to submit your business details and begin requesting bulk quotes.</p>
      <BusinessLink href="/business/register">Register your business</BusinessLink>
    </section>}
    {organization && <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {(accounts.data?.length || 0) > 1 && <div className="w-full max-w-md"><BusinessSelect label="Business organisation" value={organization._id} onChange={event => router.push(dashboardPath(event.target.value))}>
          {accounts.data?.map(org => <option key={org._id} value={org._id}>{org.tradingName || org.registeredName}</option>)}
        </BusinessSelect></div>}
        <div className="ml-auto flex flex-wrap gap-3">
          <BusinessLink href="/my-account" tone="quiet">Personal account</BusinessLink>
          <BusinessLink href="/business/register" tone="quiet">Add an organisation</BusinessLink>
        </div>
      </div>
      <OrganizationDashboard key={organization._id} organization={organization} />
    </div>}
  </>;
}

