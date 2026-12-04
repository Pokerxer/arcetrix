'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { routes } from '@/config/routes';
import { useAuthorization } from '@/hooks/use-authorization';
import { whatsappOrderService, type WhatsAppCustomer } from '@/services/whatsapp-order.service';

export default function CustomerDirectory() {
  const { user } = useAuthorization();
  const token = user?.token;
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<{ search: string; customers?: WhatsAppCustomer[] }>();

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      whatsappOrderService.searchCustomers(token, search, controller.signal)
        .then(({ customers }) => {
          if (!controller.signal.aborted) setResult({ search, customers });
        })
        .catch(() => {
          if (!controller.signal.aborted) setResult({ search });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, token]);

  const current = result?.search === search ? result : undefined;

  return (
    <section className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Marketplace customers</h1>
      <label className="grid gap-1 text-sm font-medium">
        Find a customer
        <input value={search} onChange={event => setSearch(event.target.value)}
          className="min-h-11 rounded-lg border border-gray-200 px-3" placeholder="Search by name, phone or email" />
      </label>
      {!current && <p role="status" className="text-sm text-gray-600">Loading customers…</p>}
      {current && !current.customers && <p role="alert">Could not load customers. Edit your search to try again.</p>}
      {current?.customers?.length === 0 && <p className="text-sm text-gray-600">No matching customers.</p>}
      {!!current?.customers?.length && (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {current.customers.map(customer => (
            <li key={customer._id}>
              <Link href={routes.whatsappOrders.customer(customer._id)} className="block px-4 py-3 hover:bg-gray-50">
                <p className="font-semibold">{customer.firstName} {customer.lastName}</p>
                <p className="break-words text-sm text-gray-600">{[customer.email, customer.phone].filter(Boolean).join(' · ')}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
