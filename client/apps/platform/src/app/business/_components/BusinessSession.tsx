'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { businessReturnPath, withBusinessReturnPath } from '@/lib/business-return-path';
import { BusinessHeading, BusinessLink, panel } from './BusinessUI';
import { dashboardPath, requestsHref } from './business-api';

export default function BusinessSession({ children }: { children: ReactNode }) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const pathname = usePathname();
  const query = useSearchParams();
  const returnTo = businessReturnPath(`${pathname}?${query}`) || '/business/dashboard';

  if (isLoading) return <p role="status">Checking your account…</p>;
  if (isAuthenticated && user) {
    const organization = query.get('organization');
    const tabs = [
      { name: 'Dashboard', href: organization ? dashboardPath(organization) : '/business/dashboard', current: pathname === '/business/dashboard' },
      { name: 'Procurement requests', href: requestsHref(organization || undefined), current: pathname.startsWith('/business/requests') },
      { name: 'Register a business', href: '/business/register', current: pathname === '/business/register' },
    ];
    return <div key={user._id || user.id}>
      <nav aria-label="Business workspace" className="mb-5 flex flex-wrap gap-x-4 gap-y-1 border-b border-zinc-200 sm:gap-x-6">
        {tabs.map(({ name, href, current }) => <Link href={href} key={name} aria-current={current ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center border-b-2 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202] ${current ? 'border-[#b20202] text-[#b20202]' : 'border-transparent text-zinc-600 hover:text-[#b20202]'}`}>{name}</Link>)}
      </nav>
      {children}
    </div>;
  }
  return <div className="mx-auto max-w-2xl">
    <BusinessHeading title="Continue to DrinksHarbour Business" description="Use your DrinksHarbour account to register a business, manage requests and review quotes." back="/business" backLabel="DrinksHarbour Business" />
    <div className={`${panel} flex flex-wrap gap-3`}>
      <BusinessLink href={withBusinessReturnPath('/login', returnTo)}>Sign in</BusinessLink>
      <BusinessLink href={withBusinessReturnPath('/register', returnTo)} tone="quiet">Create a login</BusinessLink>
    </div>
  </div>;
}
