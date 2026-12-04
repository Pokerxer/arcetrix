'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthorization } from '@/hooks/use-authorization';
import { routes } from '@/config/routes';
import { whatsappOrderService, type WhatsAppQuotation } from '@/services/whatsapp-order.service';
import OrderBuilder from './order-builder';

const listHref = `${routes.whatsappOrders.list}#saved-quotations`;

export default function EditQuotationView({ id }: { id: string }) {
  const { user } = useAuthorization();
  const token = user?.token;
  const [result, setResult] = useState<{ id: string; quote?: WhatsAppQuotation; error?: string }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    whatsappOrderService.getQuotation(token, id, controller.signal)
      .then(({ quote }) => { if (!controller.signal.aborted) setResult({ id, quote }); })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ id, error: error instanceof Error ? error.message : 'Could not load quotation' });
      });
    return () => controller.abort();
  }, [token, id, attempt]);

  const current = result?.id === id ? result : undefined;
  if (current?.quote && !current.quote.paymentLocked) return <OrderBuilder key={id} quotation={current.quote} />;
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <h1 className="font-lexend text-xl font-semibold text-gray-900">Edit quotation</h1>
      {current?.quote?.paymentLocked ? <p className="mt-2 text-sm text-gray-700">Editing is locked because payment has started.</p>
        : current?.error ? <p className="mt-2 text-sm text-red-700" role="alert">{current.error}</p>
        : <p className="mt-2 text-sm text-gray-600" role="status">Loading quotation…</p>}
      <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-brand">
        <Link href={listHref}>Back to quotations</Link>
        {current?.error && <button type="button" onClick={() => { setResult(undefined); setAttempt(value => value + 1); }}>Try again</button>}
      </div>
    </section>
  );
}
