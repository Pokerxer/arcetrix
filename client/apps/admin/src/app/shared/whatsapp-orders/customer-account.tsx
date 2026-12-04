'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import CustomerPaymentLink from './customer-payment-link';
import { routes } from '@/config/routes';
import { useAuthorization } from '@/hooks/use-authorization';
import { whatsappOrderService, type WhatsAppCustomer } from '@/services/whatsapp-order.service';

export default function CustomerAccount({ id }: { id: string }) {
  const { user } = useAuthorization();
  const token = user?.token;
  const canManage = user?.role === 'super_admin';
  const [customer, setCustomer] = useState<WhatsAppCustomer>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    whatsappOrderService.getCustomerContext(token, id, controller.signal)
      .then(({ customer }) => { if (!controller.signal.aborted) setCustomer(customer); })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load the customer account.'); });
    return () => controller.abort();
  }, [id, token]);

  return (
    <div className="max-w-3xl space-y-5">
      <Link href={routes.whatsappOrders.customers} className="text-sm font-medium text-brand">Marketplace customers</Link>
      <header>
        <h1 className="text-xl font-semibold">{customer ? `${customer.firstName} ${customer.lastName}` : 'Customer account'}</h1>
        {customer && <p className="text-sm text-gray-600">{[customer.email, customer.phone].filter(Boolean).join(' · ')}</p>}
      </header>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {customer && canManage && token && <CustomerPaymentLink key={id} id={id} token={token} />}
    </div>
  );
}
