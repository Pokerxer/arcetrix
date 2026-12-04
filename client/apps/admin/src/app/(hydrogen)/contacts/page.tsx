'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ContactsList from '@/app/shared/contacts/contacts-list';

function ContactsWorkspace() {
  const tenantView = useSearchParams().get('scope') === 'tenant';
  return <ContactsList key={tenantView ? 'tenant' : 'default'} tenantView={tenantView} />;
}

export default function ContactsPage() {
  return <Suspense fallback={<p role="status" className="p-6">Loading contacts…</p>}><ContactsWorkspace /></Suspense>;
}
