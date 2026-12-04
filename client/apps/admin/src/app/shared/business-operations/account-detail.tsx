'use client';

import { useState } from 'react';
import { useBusinessAction, useBusinessResource } from './business-api';
import { Attachments, DataList, History } from './details';
import type { MembershipTier, Organization } from './records';
import { date, Feedback, Field, Heading, inputClass, label, money, panel, primary, Status } from './ui';

const transitions: Record<string, string[]> = {
  pending_verification: ['under_review', 'additional_information_required', 'approved', 'rejected'],
  under_review: ['additional_information_required', 'approved', 'rejected'],
  additional_information_required: ['under_review', 'approved', 'rejected'],
  approved: ['suspended'],
  suspended: ['approved', 'rejected'],
  rejected: ['under_review'],
};

export default function AccountDetail({ id }: { id: string }) {
  const path = `/admin/organizations/${id}`;
  const account = useBusinessResource<Organization>(path);
  const org = account.data?.data;

  if (!org) return <Feedback busy={account.busy} error={account.error} retry={account.reload} />;
  return <>
    <Heading title={org.registeredName}>Review business verification and membership details.</Heading>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]">
      <div className="space-y-5">
        <section className={panel}>
          <h2 className="mb-4 text-lg font-semibold">Business profile</h2>
          <DataList rows={[
            ['Verification', <Status key="status" value={org.status} />],
            ['Membership', label(org.tier)],
            ['Trading name', org.tradingName],
            ['Category', label(org.category)],
            ['Contact', org.contactName],
            ['Email', org.email],
            ['Phone', org.phone],
            ['Business address', [org.address, org.city, org.state].filter(Boolean).join(', ')],
            ['CAC number', org.cacNumber],
            ['Locations', org.deliveryLocations?.join(' · ')],
            ['Branches', org.branchCount],
            ['Estimated monthly spend', org.monthlySpend == null ? undefined : money(org.monthlySpend)],
            ['Beverage categories', org.beverageCategories?.map(label).join(', ')],
            ['Membership expiry', date(org.membershipExpiresAt)],
            ['Requirements', org.requirements],
            ['Latest review note', org.reviewNote],
          ]} />
        </section>
        <Attachments title="Verification documents" records={org.documents} path={`${path}/documents`} />
        <History entries={org.history} />
      </div>
      <ReviewForm key={`${org._id}:${org.status}:${org.tier}:${org.membershipExpiresAt}`} org={org} path={path} reload={account.reload} />
    </div>
  </>;
}

function ReviewForm({ org, path, reload }: { org: Organization; path: string; reload: () => void }) {
  const [status, setStatus] = useState('');
  const [tier, setTier] = useState(org.tier);
  const [expiry, setExpiry] = useState(org.membershipExpiresAt?.slice(0, 10) || '');
  const [reviewNote, setReviewNote] = useState('');
  const tiers = useBusinessResource<MembershipTier[]>('/admin/membership-tiers');
  const action = useBusinessAction();
  const allowed = transitions[org.status] || [];
  const tierChanged = tier !== org.tier;
  const [manager, setManager] = useState(org.accountManagerId || '');
  const managerChanged = manager.trim() !== (org.accountManagerId || '');
  const [eligibility, setEligibility] = useState<{ tier: string; completedOrders: number; netCompletedSpend: number; minimumCompletedSpend: number | null; meetsSpendThreshold: boolean | null }>();
  const eligibilityAction = useBusinessAction();
  const currentEligibility = eligibility?.tier === tier ? eligibility : undefined;
  const expiryChanged = expiry !== (org.membershipExpiresAt?.slice(0, 10) || '');
  const requiresNote = ['additional_information_required', 'rejected', 'suspended'].includes(status);
  const canEditMembership = (status || org.status) === 'approved';

  return <form className={`${panel} h-fit space-y-4`} onSubmit={(event) => {
    event.preventDefault();
    void action.perform(async () => {
      await tiers.call(path, 'PATCH', {
        ...(status && { status }),
        ...(canEditMembership && tierChanged && { tier }),
        ...(canEditMembership && expiryChanged && { membershipExpiresAt: expiry || null }),
        ...(canEditMembership && managerChanged && { accountManagerId: manager.trim() || null }),
        ...(reviewNote.trim() && { reviewNote: reviewNote.trim() }),
      });
      setReviewNote('');
      setStatus('');
      reload();
    }, 'Business account saved.');
  }}>
    <h2 className="text-lg font-semibold">Review account</h2>
    {allowed.length > 0 && <Field label="Move to">
      <select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">Keep current status</option>
        {allowed.map((value) => <option key={value} value={value}>{label(value)}</option>)}
      </select>
    </Field>}
    {canEditMembership && <>
      <Feedback error={tiers.error} retry={tiers.reload} />
      <Field label="Membership tier">
        <select className={inputClass} value={tier} onChange={(event) => setTier(event.target.value)}>
          <option value={org.tier}>{tiers.data?.data.find((entry) => entry.code === org.tier)?.name || label(org.tier)}</option>
          {tiers.data?.data.filter((entry) => entry.active !== false && entry.code !== org.tier).map((entry) => <option key={entry.code} value={entry.code}>{entry.name}</option>)}
        </select>
      </Field>
      <button type="button" className="min-h-10 rounded-lg border border-muted px-3 text-sm font-medium"
        disabled={eligibilityAction.working} onClick={() => void eligibilityAction.perform(async () => {
          const response = await tiers.call<Omit<NonNullable<typeof eligibility>, 'tier'>>(
            `${path}/membership-eligibility?${new URLSearchParams({ tier })}`,
          );
          setEligibility({ tier, ...response.data });
        }, '')}>{eligibilityAction.working ? 'Checking…' : 'Check verified spend'}</button>
      <Feedback error={eligibilityAction.failure} />
      {currentEligibility && <p className="rounded-lg bg-gray-50 p-3 text-sm" role="status">
        {money(currentEligibility.netCompletedSpend)} net spend across {currentEligibility.completedOrders} completed orders.
        {currentEligibility.minimumCompletedSpend != null && ` ${currentEligibility.meetsSpendThreshold ? 'Meets' : 'Below'} the ${money(currentEligibility.minimumCompletedSpend)} threshold.`}
      </p>}
      <Field label="Account manager user ID">
        <input className={inputClass} value={manager} onChange={(event) => setManager(event.target.value)} pattern="[0-9a-fA-F]{24}" />
      </Field>
      <Field label="Membership expiry">
        <input type="date" className={inputClass} value={expiry} onChange={(event) => setExpiry(event.target.value)} />
      </Field>
    </>}
    {(allowed.length > 0 || canEditMembership) && <>
      <Field label={requiresNote ? 'Customer-visible reason (required)' : 'Review note'}>
        <textarea className={inputClass} value={reviewNote} required={requiresNote} maxLength={1500} onChange={(event) => setReviewNote(event.target.value)} />
      </Field>
      <Feedback error={action.failure} />
      {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
      <button type="submit" className={primary} disabled={action.working || !(status || (canEditMembership && (tierChanged || expiryChanged || managerChanged)))}>{action.working ? 'Saving…' : 'Save review'}</button>
    </>}
    {!allowed.length && !canEditMembership && <p className="text-sm text-gray-600">Waiting for the customer to submit this draft.</p>}
  </form>;
}
