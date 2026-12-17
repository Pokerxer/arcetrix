'use client';

import { useState } from 'react';
import { useBusinessAction, useBusinessResource } from './business-api';
import type { MembershipTier } from './records';
import { buttonClass, Feedback, Field, Heading, inputClass, panel, primary } from './ui';
import { getCurrencySymbol } from '@/lib/currency';

export default function MembershipSettings() {
  const [adding, setAdding] = useState(false);
  const tiers = useBusinessResource<MembershipTier[]>('/admin/membership-tiers');

  return <>
    <Heading title="Business membership">Configure eligibility, benefits and review terms for each membership tier.</Heading>
    <Feedback busy={tiers.busy} error={tiers.error} retry={tiers.reload} />
    {!adding && <button type="button" className={`${buttonClass} mb-4`} onClick={() => setAdding(true)}>Add tier</button>}
    <div className="grid gap-4 lg:grid-cols-3">
      {adding && <MembershipForm tier={{ code: '', name: '', active: true }} call={tiers.call}
        reload={() => { setAdding(false); tiers.reload(); }} close={() => setAdding(false)}
        codes={tiers.data?.data.map((entry) => entry.code) || []}
      />}
      {tiers.data?.data.map((tier) => <MembershipForm key={tier.code} tier={tier} call={tiers.call} reload={tiers.reload} />)}
    </div>
  </>;
}

function MembershipForm({ tier, call, reload, close, codes = [] }: {
  tier: MembershipTier;
  call: ReturnType<typeof useBusinessResource>['call'];
  reload: () => void;
  close?: () => void;
  codes?: string[];
}) {
  const action = useBusinessAction();
  return <form className={`${panel} flex flex-col gap-4`} onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (key: string) => String(fields.get(key) || '').trim();
    const number = (key: string) => text(key) ? Number(text(key)) : null;
    void action.perform(async () => {
      const code = tier.code || text('code');
      if (codes.includes(code)) throw new Error('That tier code already exists.');
      await call(`/admin/membership-tiers/${code}`, 'PUT', {
        name: text('name'),
        eligibility: text('eligibility'),
        benefits: text('benefits').split('\n').map((line) => line.trim()).filter(Boolean),
        minimumCompletedSpend: number('minimumCompletedSpend'),
        reviewPeriodDays: number('reviewPeriodDays'),
        expiryDays: number('expiryDays'),
        discountPercentage: number('discountPercentage'),
        active: tier.code === 'business' || fields.has('active'),
      });
      reload();
    }, 'Membership tier saved.');
  }}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{tier.name || 'New membership tier'}</h2>
      {close && <button type="button" className={buttonClass} onClick={close}>Cancel</button>}
    </div>
    {!tier.code && <Field label="Tier code (lowercase letters, numbers and underscores)"><input name="code" className={inputClass} required minLength={2} maxLength={40} pattern="[a-z][a-z0-9_]+" /></Field>}
    <Field label="Display name"><input name="name" className={inputClass} defaultValue={tier.name} required maxLength={100} /></Field>
    <Field label="Eligibility"><textarea name="eligibility" className={inputClass} defaultValue={tier.eligibility} maxLength={1000} /></Field>
    <Field label="Benefits, one per line"><textarea name="benefits" className={inputClass} defaultValue={tier.benefits?.join('\n')} rows={4} /></Field>
    <Field label={`Minimum completed spend (${getCurrencySymbol()})`}><input name="minimumCompletedSpend" className={inputClass} type="number" min="0" step="0.01" defaultValue={tier.minimumCompletedSpend ?? ''} /></Field>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Review period (days)"><input name="reviewPeriodDays" className={inputClass} type="number" min="1" defaultValue={tier.reviewPeriodDays ?? ''} /></Field>
      <Field label="Expiry (days)"><input name="expiryDays" className={inputClass} type="number" min="1" defaultValue={tier.expiryDays ?? ''} /></Field>
    </div>
    <Field label="Discount (%)"><input name="discountPercentage" className={inputClass} type="number" min="0" max="100" step="0.01" defaultValue={tier.discountPercentage ?? ''} /></Field>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={tier.active !== false} disabled={tier.code === 'business'} /> Active</label>
    <Feedback error={action.failure} />
    {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
    <button className={`${primary} mt-auto`} type="submit" disabled={action.working}>{action.working ? 'Saving…' : 'Save tier'}</button>
  </form>;
}
