import { Suspense, type ReactNode } from 'react';
import type { Metadata } from 'next';
import BusinessSession from '../_components/BusinessSession';

export const metadata: Metadata = { robots: { index: false, follow: false, googleBot: { index: false, follow: false } } };

export default function PrivateBusinessLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-[60vh] bg-zinc-50 text-zinc-950">
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-8 sm:py-7">
      <Suspense fallback={<p role="status">Loading DrinksHarbour Business…</p>}>
        <BusinessSession>{children}</BusinessSession>
      </Suspense>
    </div>
  </div>;
}
