// My Profile header: the signed-in user's photo, name, email, role and business,
// on the Arcetrix Core red launcher gradient (see app/shared/home/menu-home-page.tsx).
import Link from 'next/link';
import { Avatar } from 'rizzui';
import {
  PiGearSixDuotone,
  PiShieldCheckDuotone,
  PiStorefrontDuotone,
} from 'react-icons/pi';
import { routes } from '@/config/routes';
import type { MyAccount } from '@/app/shared/account-settings/account-api';
import {
  roleLabel,
  statusLabel,
  workspaceLabel,
} from '@/app/shared/account-settings/account-format';

export const LAUNCHER_GRADIENT =
  'radial-gradient(120% 120% at 15% 0%,#c20202 0%,#9a0101 42%,#5e0101 100%)';

const chip =
  'inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white ring-1 ring-inset ring-white/25';

const action =
  'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#9a0101]';

export default function ProfileHeader({ account }: { account: MyAccount }) {
  const workspace = workspaceLabel(account.tenant);
  const status = statusLabel(account.status);
  return (
    <header
      className="relative isolate overflow-hidden rounded-2xl p-5 text-white shadow-lg shadow-red-950/20 sm:p-7 md:p-8"
      style={{ background: LAUNCHER_GRADIENT }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-white/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 right-0 -z-10 h-80 w-80 rounded-full bg-black/25 blur-3xl"
      />

      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <Avatar
            src={account.avatarUrl || undefined}
            name={account.displayName}
            size="xl"
            className="!h-20 !w-20 shrink-0 !bg-white/20 !text-2xl !font-semibold !text-white ring-4 ring-white/25 md:!h-24 md:!w-24"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-red-100/70">
              My profile
            </p>
            <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-white md:text-3xl">
              {account.displayName}
            </h1>
            <p className="mt-0.5 break-all text-sm text-red-50/85">
              {account.email}
            </p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Account summary">
              <li className={chip}>{roleLabel(account.role)}</li>
              <li className={chip}>
                <span
                  aria-hidden
                  className={`h-1.5 w-1.5 rounded-full ${
                    status.tone === 'good'
                      ? 'bg-emerald-300'
                      : status.tone === 'bad'
                        ? 'bg-amber-300'
                        : 'bg-white/60'
                  }`}
                />
                {status.label}
              </li>
              <li className={`${chip} min-w-0`}>
                <PiStorefrontDuotone aria-hidden className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {workspace.name} · {workspace.host}
                </span>
              </li>
            </ul>
          </div>
        </div>

        <nav
          aria-label="Account shortcuts"
          className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2"
        >
          <Link
            href={routes.account.settings}
            className={`${action} bg-white text-[#9a0101] hover:bg-red-50`}
          >
            <PiGearSixDuotone aria-hidden className="h-4 w-4" />
            Account settings
          </Link>
          <Link
            href={routes.account.security}
            className={`${action} bg-white/10 text-white ring-1 ring-inset ring-white/30 hover:bg-white/20`}
          >
            <PiShieldCheckDuotone aria-hidden className="h-4 w-4" />
            Password &amp; security
          </Link>
        </nav>
      </div>
    </header>
  );
}
