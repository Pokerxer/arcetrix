'use client';

import { useState } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { PiCheckCircle, PiClipboardText, PiX } from 'react-icons/pi';
import type { Quote } from './quote-types';
import { getCurrencyCode, getCurrencyLocale, getCurrencySymbol } from '@/lib/currency';

const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50';
const input = 'min-h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-900 disabled:opacity-50';
const channels = [
  ['bank_transfer', 'Bank transfer'],
  ['cash', 'Cash'],
  ['pos', 'POS / card terminal'],
  ['cheque', 'Cheque'],
] as const;
const nairaFormat = new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode() });

/** Confirm an out-of-band payment (bank transfer, cash, POS) from staff —
 *  records the receipt, updates the order and emails the buyer. */
export default function QuoteRecordPayment({ quote, path, call, reload }: {
  quote: Quote;
  path: string;
  call: <T>(path: string, method?: string, body?: unknown) => Promise<{ data: T }>;
  reload: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState(String(quote.balance));
  const [channel, setChannel] = useState<string>('bank_transfer');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const value = Number(amount);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const { data } = await call<{ paid: boolean }>(`${path}/${encodeURIComponent(quote._id)}/record-payment`, 'POST',
        { amount: value, channel, reference: reference.trim() || undefined, note: note.trim() || undefined });
      setMessage(data.paid ? 'Payment recorded. The order is confirmed and the customer has been notified.' : 'Partial payment recorded. The balance stays due on this quotation.');
      reload();
    } catch (cause) {
      setMessage('');
      setError(cause instanceof Error ? cause.message : 'Could not record the payment.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className={secondary} onClick={() => setOpen(true)}>
      <PiClipboardText size={16} aria-hidden /> Record payment
    </button>
    <Dialog open={open} onClose={setOpen} className="relative z-[120]">
      <DialogBackdrop className="fixed inset-0 bg-gray-950/50" />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-end justify-center sm:items-center sm:p-5">
          <DialogPanel className="w-full max-w-md rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
            <header className="flex items-start gap-3 border-b border-gray-100 p-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <PiCheckCircle size={20} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-lg font-semibold text-gray-900">Record a received payment</DialogTitle>
                <p className="break-words text-sm text-gray-500">Balance due {nairaFormat.format(quote.balance)}</p>
              </div>
              <button type="button" data-autofocus aria-label="Close record payment" onClick={() => setOpen(false)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                <PiX size={18} aria-hidden />
              </button>
            </header>
            <div className="space-y-3 p-5">
              <label className="grid gap-1 text-sm font-medium text-gray-700">
                Amount received ({getCurrencySymbol()})
                <input className={input} type="number" inputMode="decimal" min="0.01" step="0.01" max={quote.balance}
                  value={amount} onChange={event => setAmount(event.target.value)} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-gray-700">
                How it was received
                <select className={input} value={channel} onChange={event => setChannel(event.target.value)}>
                  {channels.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-gray-700">
                Payment reference <span className="font-normal text-gray-500">(bank reference, receipt number — optional)</span>
                <input className={input} value={reference} maxLength={120} onChange={event => setReference(event.target.value)} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-gray-700">
                Internal note <span className="font-normal text-gray-500">(recorded in the audit log)</span>
                <input className={input} value={note} maxLength={500} onChange={event => setNote(event.target.value)} />
              </label>
              {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-800">{message}</p>}
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            </div>
            <footer className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-4">
              <button type="button" className={secondary} onClick={() => setOpen(false)} disabled={busy}>Close</button>
              <button type="button" className={primary} disabled={busy || !(value > 0)}
                onClick={() => void submit()}>
                {busy ? 'Recording…' : message ? 'Record another' : 'Record payment'}
              </button>
            </footer>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  </>;
}
