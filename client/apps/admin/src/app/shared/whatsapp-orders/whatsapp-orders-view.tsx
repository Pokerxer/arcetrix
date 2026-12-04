'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PiCaretDown, PiPlusBold, PiWhatsappLogo } from 'react-icons/pi';
import { useAuthorization } from '@/hooks/use-authorization';
import { routes } from '@/config/routes';
import { whatsappOrderService } from '@/services/whatsapp-order.service';
import IntakeList, { type Row } from './intake-list';
import SavedQuotations from './saved-quotations';

interface OrdersPage {
  orders?: Row[];
  pagination?: { total: number; pages: number };
}

type RequestResult = {
  key: string;
} & ({ data: OrdersPage; error?: never } | { data?: never; error: string });

const jumpLink = 'inline-flex min-h-9 items-center gap-1.5 rounded-md font-medium decoration-white/60 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white';

export default function WhatsAppOrdersView() {
  const { user } = useAuthorization();
  const token = user?.token || '';
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RequestResult>();
  const requestKey = `${page}:${attempt}`;

  useEffect(() => {
    if (!token) return;
    let current = true;
    whatsappOrderService.listManualOrders(token, { page })
      .then(body => { if (current) setResult({ key: requestKey, data: body as OrdersPage }); })
      .catch(reason => {
        if (current) setResult({ key: requestKey, error: reason instanceof Error ? reason.message : 'Could not load orders' });
      });
    return () => { current = false; };
  }, [page, requestKey, token]);

  const current = token && result?.key === requestKey ? result : undefined;

  return (
    <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
      <header className="rounded-2xl bg-[#133c32] px-5 py-5 text-white sm:px-7 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-start gap-3 sm:items-center sm:gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/20 bg-white/10 text-[#c3f0db] sm:size-14"
              aria-hidden="true">
              <PiWhatsappLogo className="h-6 w-6 sm:h-8 sm:w-8" />
            </span>
            <div>
              <h1 className="font-lexend text-2xl font-semibold tracking-tight text-white sm:text-3xl">WhatsApp orders</h1>
              <nav aria-label="On this page" className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-[#d6e9e1]">
                <a href="#saved-quotations" className={jumpLink}>Saved quotations <PiCaretDown aria-hidden="true" /></a>
                <a href="#order-history" className={jumpLink}>Order history <PiCaretDown aria-hidden="true" /></a>
              </nav>
            </div>
          </div>
          <Link href={routes.whatsappOrders.create}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-[#133c32] hover:bg-[#eaf5f0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <PiPlusBold size={15} aria-hidden="true" /> New WhatsApp order
          </Link>
        </div>
      </header>

      <SavedQuotations token={token} />
      <IntakeList rows={current?.data?.orders ?? []} loading={!current} error={current?.error}
        page={page} pageCount={current?.data?.pagination?.pages} total={current?.data?.pagination?.total}
        onPageChange={setPage} onRetry={() => setAttempt(value => value + 1)} />
    </div>
  );
}
