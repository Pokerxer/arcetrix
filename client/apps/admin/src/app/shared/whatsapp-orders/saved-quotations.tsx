'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { routes } from '@/config/routes';
import { whatsappOrderService, type WhatsAppQuotation } from '@/services/whatsapp-order.service';
import QuotationPaymentLink from './quotation-payment-link';
import { printWhatsappQuotation } from '@/utils/print/whatsapp-order-print';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency-ngn';

const currency = new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode() });

export default function SavedQuotations({ token }: { token: string }) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ page: number; quotes: WhatsAppQuotation[]; hasMore: boolean }>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    whatsappOrderService.listQuotations(token, page, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ page, ...data }); })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load quotations');
      });
    return () => controller.abort();
  }, [token, page, attempt]);

  const current = result?.page === page ? result : undefined;
  return (
    <section id="saved-quotations" className="scroll-mt-4 rounded-xl border border-gray-200 p-4 text-sm">
      <h2 className="font-semibold text-gray-900">Saved quotations</h2>
      {error ? (
        <p className="mt-2" role="alert">
          {error}{' '}
          <button type="button" className="underline" onClick={() => { setError(''); setAttempt(value => value + 1); }}>
            Retry
          </button>
        </p>
      ) : !current ? <p className="mt-2 text-gray-500">Loading quotations…</p>
        : current.quotes.length ? (
          <ul className="mt-2 divide-y divide-gray-100">
            {current.quotes.map(quote => (
              <li key={quote._id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{quote.customer.fullName || 'Customer'}</p>
                  <p className="text-gray-500">
                    {new Date(quote.createdAt).toLocaleDateString('en-NG')} · {currency.format(quote.total)}
                    {quote.shippingFee === null && ' excluding delivery'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {quote.paymentLocked ? (
                    <span className="text-xs text-gray-500">Editing locked · payment started</span>
                  ) : (
                    <Link href={routes.whatsappOrders.editQuotation(quote._id)} className="rounded border px-3 py-1.5 hover:bg-gray-50">
                      Edit quotation
                    </Link>
                  )}
                  <QuotationPaymentLink key={quote.revision ?? 0} quote={quote} token={token} />
                  <button type="button" onClick={() => printWhatsappQuotation(quote)} className="rounded border px-3 py-1.5 hover:bg-gray-50">
                    Print quotation
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-gray-500">No saved quotations.</p>}
      {(page > 1 || current?.hasMore) && (
        <div className="mt-2 flex gap-3">
          <button type="button" disabled={page === 1} onClick={() => { setError(''); setPage(value => value - 1); }} className="underline disabled:opacity-50">Previous</button>
          <button type="button" disabled={!current?.hasMore} onClick={() => { setError(''); setPage(value => value + 1); }} className="underline disabled:opacity-50">Next</button>
        </div>
      )}
    </section>
  );
}
