'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { BusinessField, BusinessSelect, Notice, businessButton, panel, quietButton } from './BusinessUI';
import { businessFetch, errorMessage, jsonOptions, organizationPath } from './business-api';
import { businessDate, businessLabel, type Organization } from './business-types';
import { useBusinessData } from './useBusinessData';

interface TeamMember {
  user: string;
  profile?: { email?: string; firstName?: string; lastName?: string };
  role: string;
}
interface Team {
  members: TeamMember[];
  invitations: { _id: string; email: string; role: string; expiresAt: string }[];
}
const roles = ['admin', 'procurement_manager', 'purchasing_officer', 'accountant', 'finance_approver', 'read_only'];

export default function BusinessTeam({ organization }: { organization: Organization }) {
  const { user } = useAuth();
  const canManage = ['owner', 'admin'].includes(organization.membershipRole || '');
  const assignable = organization.membershipRole === 'owner' ? roles : roles.filter(role => role !== 'admin');
  const path = `${organizationPath(organization._id)}/team`;
  const [expanded, setExpanded] = useState(false);
  const team = useBusinessData<Team>(expanded && canManage ? path : null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();

  if (!canManage) return null;

  async function save(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNotice(undefined);
    try { await action(); setNotice({ message }); }
    catch (cause) { setNotice({ message: errorMessage(cause), error: true }); }
    finally { team.reload(); setBusy(false); }
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void save(async () => {
      const result = await businessFetch<{ emailSent: boolean }>(`${path}/invitations`, jsonOptions('POST', { email: data.get('email'), role: data.get('role') }));
      if (!result.emailSent) throw new Error('Invitation saved, but email delivery failed. Revoke it before trying again.');
      form.reset();
    }, 'Invitation sent.');
  }

  function changeRole(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const role = new FormData(event.currentTarget).get('role');
    void save(() => businessFetch(`${path}/${id}`, jsonOptions('PATCH', { role })), 'Team role updated.');
  }

  return <section className={panel}>
    <button type="button" className="text-lg font-semibold underline-offset-4 hover:underline" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>Business team</button>
    {expanded && <div className="mt-4 space-y-4">
      {team.loading && <p role="status">Loading team…</p>}
      {team.error && <Notice error message={team.error} />}
      {notice && <Notice {...notice} />}
      {team.data?.members.map(member => {
        const id = member.user;
        const canEdit = id && assignable.includes(member.role) && id !== user?._id && id !== user?.id;
        const name = [member.profile?.firstName, member.profile?.lastName].filter(Boolean).join(' ') || member.profile?.email || 'Team member';
        return <div key={id} className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3">
          <p className="break-all">{name}<span className="ml-2 text-sm text-zinc-600">{businessLabel(member.role)}</span></p>
          {canEdit && <form className="flex flex-wrap items-end gap-2" onSubmit={event => changeRole(event, id)}>
            <BusinessSelect label={`Role for ${name}`} name="role" defaultValue={member.role} disabled={busy}>{assignable.map(role => <option key={role} value={role}>{businessLabel(role)}</option>)}</BusinessSelect>
            <button type="submit" className={quietButton} disabled={busy}>Save role</button>
            <button type="button" className={quietButton} disabled={busy} onClick={() => {
              if (window.confirm(`Remove access for ${name}?`)) void save(() => businessFetch(`${path}/${id}`, { method: 'DELETE' }), 'Team access removed.');
            }}>Remove</button>
          </form>}
        </div>;
      })}
      {Boolean(team.data?.invitations.length) && <div>
        <h3 className="font-semibold">Pending invitations</h3>
        <ul className="mt-2 space-y-2 text-sm">{team.data?.invitations.map(invite => <li key={invite._id} className="flex flex-wrap items-center gap-2">{invite.email} · {businessLabel(invite.role)} · Expires {businessDate(invite.expiresAt)}
          {assignable.includes(invite.role) && <button type="button" className={quietButton} disabled={busy} onClick={() => void save(() => businessFetch(`${path}/invitations/${invite._id}`, { method: 'DELETE' }), 'Invitation revoked.')}>Revoke</button>}
        </li>)}</ul>
      </div>}
      {organization.status === 'approved' && <form onSubmit={invite} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
        <BusinessField label="Invite by email" name="email" type="email" required />
        <BusinessSelect label="Role" name="role" defaultValue="purchasing_officer">{assignable.map(role => <option key={role} value={role}>{businessLabel(role)}</option>)}</BusinessSelect>
        <button type="submit" className={businessButton} disabled={busy}>Send invitation</button>
      </form>}
    </div>}
  </section>;
}
