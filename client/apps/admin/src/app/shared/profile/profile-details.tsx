// My Profile body: contact, workspace and security facts from GET /api/users/me.
import Link from 'next/link';
import type { IconType } from 'react-icons';
import {
  PiAddressBookDuotone,
  PiArrowRight,
  PiBuildingsDuotone,
  PiLockKeyDuotone,
} from 'react-icons/pi';
import { routes } from '@/config/routes';
import type { MyAccount } from '@/app/shared/account-settings/account-api';
import {
  formatAccountDate,
  formatAccountDateTime,
  roleLabel,
  statusLabel,
  workspaceLabel,
} from '@/app/shared/account-settings/account-format';

type Tone = 'good' | 'bad' | 'neutral';

const TONE_CLASS: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400',
  bad: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400',
  neutral: 'bg-gray-100 text-gray-700 ring-gray-500/20',
};

function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE_CLASS[tone]}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

const muted = (text: string) => <span className="font-normal text-gray-500">{text}</span>;

interface Row {
  label: string;
  value: React.ReactNode;
}

function DetailCard({
  id,
  title,
  icon: Icon,
  rows,
  action,
  footer,
  className = '',
}: {
  className?: string;
  id: string;
  title: string;
  icon: IconType;
  rows: Row[];
  action?: { href: string; label: string; srLabel: string };
  footer?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex flex-col rounded-2xl border border-muted bg-white p-5 shadow-sm dark:bg-gray-50 md:p-6 ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id={id} className="flex items-center gap-2.5 text-base font-semibold text-gray-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-[#c20202] dark:bg-red-500/10 dark:text-red-400">
            <Icon aria-hidden className="h-5 w-5" />
          </span>
          {title}
        </h2>
        {action && (
          <Link
            href={action.href}
            aria-label={`${action.label} ${action.srLabel}`}
            className="rounded-md px-1 text-sm font-semibold text-[#c20202] underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:text-red-400"
          >
            {action.label}
          </Link>
        )}
      </div>
      <dl className="divide-y divide-dashed divide-gray-200">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <dt className="shrink-0 text-sm text-gray-500">{row.label}</dt>
            <dd className="min-w-0 break-words text-sm font-medium text-gray-900 sm:text-end">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {footer && <div className="mt-auto pt-3">{footer}</div>}
    </section>
  );
}

function Nudge({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-[#9a0101] transition-colors hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:bg-red-500/10 dark:text-red-300"
    >
      <span>{children}</span>
      <PiArrowRight aria-hidden className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export default function ProfileDetails({ account }: { account: MyAccount }) {
  const workspace = workspaceLabel(account.tenant);
  const status = statusLabel(account.status);
  const securityHref = routes.account.security;
  return (
    <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      <DetailCard
        id="profile-contact"
        title="Contact"
        icon={PiAddressBookDuotone}
        action={{ href: routes.account.settings, label: 'Edit', srLabel: 'contact details' }}
        rows={[
          { label: 'Email', value: <span className="break-all">{account.email}</span> },
          {
            label: 'Email status',
            value: account.emailVerified ? (
              <Pill tone="good">Verified</Pill>
            ) : (
              <Pill tone="bad">Not verified</Pill>
            ),
          },
          { label: 'Phone', value: account.phone || muted('Not added') },
        ]}
        footer={
          !account.phone && (
            <Nudge href={routes.account.settings}>Add a phone number</Nudge>
          )
        }
      />
      <DetailCard
        id="profile-workspace"
        title="Workspace"
        icon={PiBuildingsDuotone}
        rows={[
          { label: 'Business', value: workspace.name },
          { label: account.tenant ? 'Address' : 'Scope', value: workspace.host },
          { label: 'Role', value: roleLabel(account.role) },
          { label: 'Account status', value: <Pill tone={status.tone}>{status.label}</Pill> },
        ]}
      />
      <DetailCard
        id="profile-security"
        className="md:col-span-2 xl:col-span-1"
        title="Security"
        icon={PiLockKeyDuotone}
        action={{ href: securityHref, label: 'Manage', srLabel: 'password and security' }}
        rows={[
          {
            label: 'Two-factor',
            value: account.mfaEnabled ? (
              <span className="inline-flex flex-wrap items-center justify-end gap-2">
                <Pill tone="good">On</Pill>
                {account.mfaEnabledAt && (
                  <span className="text-xs font-normal text-gray-500">
                    since {formatAccountDate(account.mfaEnabledAt)}
                  </span>
                )}
              </span>
            ) : (
              <Pill tone="bad">Off</Pill>
            ),
          },
          {
            label: 'Last sign-in',
            value: account.lastLogin ? formatAccountDateTime(account.lastLogin) : muted('Not recorded'),
          },
          {
            label: 'Member since',
            value: account.createdAt ? formatAccountDate(account.createdAt) : muted('Not recorded'),
          },
        ]}
        footer={
          !account.mfaEnabled && (
            <Nudge href={securityHref}>Turn on two-factor sign-in</Nudge>
          )
        }
      />
    </div>
  );
}
