'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { useSession } from 'next-auth/react';
import { accountingService } from '@/services/accounting.service';
import { useAccountingDialog } from './use-accounting-dialog';
import { describeRevaluation, parseBalance, type CurrencyBank } from './fx-revaluation';

const INPUT_CLS =
  'w-full rounded border border-gray-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-gray-400';
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Revalue a currency bank account (e.g. 1110 Bank (USD)) to the balance on the bank
 * statement. The Core values it at the tenant's exchange rate on the date and posts
 * the difference as FX gain (4200) or loss (6800).
 */
export default function FxRevaluationModal({
  banks,
  onClose,
  onPosted,
}: {
  banks: CurrencyBank[];
  onClose: () => void;
  onPosted: () => void;
}) {
  const { data: session } = useSession();
  const token = (session?.user as { token?: string })?.token ?? '';
  const [currency, setCurrency] = useState(banks[0]?.currency ?? 'USD');
  const [balance, setBalance] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState('');
  const dialogRef = useAccountingDialog(onClose, busy);
  const amount = parseBalance(balance);
  const bank = banks.find((b) => b.currency === currency);

  const submit = async () => {
    if (amount === null || !date) return;
    setBusy(true);
    try {
      const res = await accountingService.fxRevaluation(token, { currency, foreignBalance: amount, date });
      const message = describeRevaluation(res.data);
      setOutcome(message);
      toast.success(res.data.entryId ? 'Revaluation posted' : 'No difference to post');
      if (res.data.entryId) onPosted();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={() => { if (!busy) onClose(); }}
      role="presentation"
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Revalue currency account"
      >
        <h3 className="text-base font-semibold text-gray-900">Revalue currency account</h3>
        <p className="mt-1 text-xs text-gray-500">
          Enter the balance on the bank statement. It is valued at your exchange rate on that
          date, and the difference to the books is posted as an FX gain (4200) or loss (6800).
          Record withdrawals and fees from this account first.
        </p>

        <div className="mt-4 space-y-3">
          <label className="block text-xs font-medium text-gray-600">
            Account
            <select className={`${INPUT_CLS} mt-1`} value={currency} onChange={(e) => { setCurrency(e.target.value); setOutcome(''); }}>
              {banks.map((b) => (
                <option key={b.code} value={b.currency}>{b.code} {b.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-gray-600">
            Statement balance ({currency})
            <input
              type="text"
              inputMode="decimal"
              className={`${INPUT_CLS} mt-1`}
              value={balance}
              onChange={(e) => { setBalance(e.target.value); setOutcome(''); }}
              placeholder="e.g. 1,610.00"
            />
            {balance && amount === null && (
              <span className="mt-1 block text-[11px] text-red-600">Enter an amount of zero or more, up to 2 decimals</span>
            )}
          </label>
          <label className="block text-xs font-medium text-gray-600">
            Statement date
            <input type="date" className={`${INPUT_CLS} mt-1`} value={date} max={today()} onChange={(e) => { setDate(e.target.value); setOutcome(''); }} />
          </label>
        </div>

        {outcome && (
          <p role="status" className="mt-4 rounded-lg bg-gray-50 p-3 text-xs text-gray-700">{outcome}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">
            {outcome ? 'Close' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || amount === null || !date || !bank}
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-50"
          >
            {busy ? 'Revaluing…' : 'Revalue'}
          </button>
        </div>
      </div>
    </div>
  );
}
