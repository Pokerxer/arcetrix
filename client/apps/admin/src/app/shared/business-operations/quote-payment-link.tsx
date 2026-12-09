'use client';

import { useState } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { PiArrowSquareOut, PiCheckCircle, PiCopy, PiLink, PiX } from 'react-icons/pi';
import type { Quote } from './quote-types';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency';

const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50';

type PaymentLinkResult = { paid?: boolean; authorizationUrl?: string; reference: string; amount: number; currency: string };
const nairaFormat = new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode() });

/** Staff-assisted checkout for a business quotation — the WhatsApp-orders
 *  payment link flow over the shared KoraPay claim, so the customer's own
 *  dashboard checkout and gateway webhooks settle the same payment. */
export default function QuotePaymentLink({ quote, path, call }: {
  quote: Quote;
  path: string;
  call: <T>(path: string, method?: string, body?: unknown) => Promise<{ data: T }>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState<PaymentLinkResult>();
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  async function generate() {
    setBusy(true);
    setError('');
    setCopyMessage('');
    try {
      const { data } = await call<PaymentLinkResult>(`${path}/${encodeURIComponent(quote._id)}/payment`, 'POST', { installment: 'balance' });
      if (!data.paid && !data.authorizationUrl) throw new Error('KoraPay did not return a checkout link.');
      setPayment(data);
    } catch (cause) {
      setPayment(undefined);
      setError(cause instanceof Error ? cause.message : 'Could not generate the payment link.');
    } finally {
      setBusy(false);
    }
  }

  function openPayment() {
    setCopyMessage('');
    setOpen(true);
    if (!busy && !payment && !error) void generate();
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopyMessage('Link copied.');
    } catch {
      setCopyMessage('Select and copy the link manually.');
    }
  }

  const url = payment?.authorizationUrl;
  const amount = nairaFormat.format(payment?.amount ?? quote.balance);

  return <>
    <button type="button" className={secondary} onClick={openPayment}>
      <PiLink size={16} aria-hidden /> Payment link
    </button>
    <Dialog open={open} onClose={setOpen} className="relative z-[120]">
      <DialogBackdrop className="fixed inset-0 bg-gray-950/50" />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-end justify-center sm:items-center sm:p-5">
          <DialogPanel className="w-full max-w-md rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
            <header className="flex items-start gap-3 border-b border-gray-100 p-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <PiLink size={20} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-lg font-semibold text-gray-900">KoraPay payment link</DialogTitle>
                {quote.customer.registeredName && <p className="break-words text-sm text-gray-500">{quote.customer.registeredName}</p>}
              </div>
              <button type="button" data-autofocus aria-label="Close payment link" onClick={() => setOpen(false)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                <PiX size={18} aria-hidden />
              </button>
            </header>
            <div className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-4 py-3">
                <div>
                  <p className="text-sm text-gray-600">Balance due</p>
                  {quote.depositAmount > 0 && <p className="text-xs text-gray-500">Approved deposit {nairaFormat.format(quote.depositAmount)}</p>}
                </div>
                <p className="text-xl font-semibold tabular-nums text-gray-900">{amount}</p>
              </div>
              {busy && <p role="status" className="text-sm text-gray-600">{url ? 'Checking payment status…' : 'Generating payment link…'}</p>}
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
              {payment?.paid && <p role="status" className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-800">
                <PiCheckCircle size={18} aria-hidden /> This quotation is fully paid.
              </p>}
              {url && !payment?.paid && <div className="space-y-1">
                <label className="grid gap-1 text-sm font-medium text-gray-700">
                  Checkout URL
                  <input readOnly value={url} onFocus={event => event.currentTarget.select()}
                    className="min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-normal text-gray-700" />
                </label>
                {payment?.reference && <p className="break-all text-xs text-gray-500">Reference {payment.reference}</p>}
                {copyMessage && <p role="status" className="text-sm text-gray-600">{copyMessage}</p>}
              </div>}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-4">
              {url && !payment?.paid ? <>
                <button type="button" onClick={() => void generate()} disabled={busy}
                  className="min-h-10 text-sm font-medium text-gray-600 hover:underline disabled:opacity-50">
                  Refresh status
                </button>
                <div className="flex flex-wrap gap-2">
                  <a href={url} target="_blank" rel="noreferrer" className={secondary}>
                    Open checkout <PiArrowSquareOut size={15} aria-hidden />
                  </a>
                  <button type="button" onClick={() => void copy(url)} className={primary}>
                    <PiCopy size={16} aria-hidden /> Copy link
                  </button>
                </div>
              </> : <>
                <button type="button" onClick={() => setOpen(false)} className={secondary}>Close</button>
                {error && <button type="button" disabled={busy} onClick={() => void generate()} className={primary}>Retry</button>}
              </>}
            </footer>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  </>;
}
