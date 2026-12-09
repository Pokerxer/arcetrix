'use client';

import { useState } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { PiArrowSquareOut, PiCheckCircle, PiCopy, PiLink, PiX } from 'react-icons/pi';
import {
  whatsappOrderService, type WhatsAppQuotation, type WhatsAppQuotationPayment,
} from '@/services/whatsapp-order.service';
import { useAuthorization } from '@/hooks/use-authorization';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency-ngn';

const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50';

export default function QuotationPaymentLink({ quote, token }: { quote: WhatsAppQuotation; token: string }) {
  const { user } = useAuthorization();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState<WhatsAppQuotationPayment>();
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  if (user?.role !== 'super_admin') return null;

  async function generate() {
    setBusy(true);
    setError('');
    setCopyMessage('');
    try {
      const { payment: result } = await whatsappOrderService.generateQuotationPaymentLink(token, quote._id);
      if (!result.paid && !result.authorizationUrl && !result.customerPaymentUrl) throw new Error('KoraPay did not return a checkout link.');
      setPayment(result);
    } catch (error) {
      setPayment(undefined);
      setError(error instanceof Error ? error.message : 'Could not generate the payment link.');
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

  const url = payment?.customerPaymentUrl ?? payment?.authorizationUrl;
  const amount = new Intl.NumberFormat(getCurrencyLocale(), {
    style: 'currency', currency: payment?.currency ?? getCurrencyCode(),
  }).format(payment?.amount ?? quote.total);

  return (
    <>
      <button type="button" disabled={!token} onClick={openPayment} className={secondary}>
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
                  {quote.customer.fullName && <p className="break-words text-sm text-gray-500">{quote.customer.fullName}</p>}
                </div>
                <button type="button" data-autofocus aria-label="Close payment link" onClick={() => setOpen(false)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                  <PiX size={18} aria-hidden />
                </button>
              </header>

              <div className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-4 py-3">
                  <div>
                    <p className="text-sm text-gray-600">Quotation total</p>
                    {quote.shippingFee === null && <p className="text-xs text-gray-500">Excludes delivery</p>}
                  </div>
                  <p className="text-xl font-semibold tabular-nums text-gray-900">{amount}</p>
                </div>

                {busy && <p role="status" className="text-sm text-gray-600">{url ? 'Checking payment status…' : 'Generating payment link…'}</p>}
                {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                {payment?.paid && (
                  <p role="status" className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-800">
                    <PiCheckCircle size={18} aria-hidden /> Quotation paid
                  </p>
                )}
                {url && !payment?.paid && (
                  <div className="space-y-1">
                    <label className="grid gap-1 text-sm font-medium text-gray-700">
                      {payment?.customerPaymentUrl ? 'Reusable customer link' : 'Checkout URL'}
                      <input readOnly value={url} onFocus={event => event.currentTarget.select()}
                        className="min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-normal text-gray-700" />
                    </label>
                    {copyMessage && <p role="status" className="text-sm text-gray-600">{copyMessage}</p>}
                  </div>
                )}
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-4">
                {url && !payment?.paid ? (
                  <>
                    <button type="button" onClick={() => void generate()} disabled={busy}
                      className="min-h-10 text-sm font-medium text-gray-600 hover:underline disabled:opacity-50">
                      Refresh status
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <a href={url} target="_blank" rel="noreferrer" className={secondary}>
                        {payment?.customerPaymentUrl ? 'Open payment page' : 'Open checkout'} <PiArrowSquareOut size={15} aria-hidden />
                      </a>
                      <button type="button" onClick={() => void copy(url)} className={primary}>
                        <PiCopy size={16} aria-hidden /> Copy link
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setOpen(false)} className={secondary}>Close</button>
                    {error && <button type="button" disabled={busy} onClick={() => void generate()} className={primary}>Retry</button>}
                  </>
                )}
              </footer>
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </>
  );
}
