'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from '@/lib/api';
import { fetchWithAuth } from '@/lib/fetchWithAuth';

type Order = { id: string; number: string; balance: number };
type Quotation = { id: string; total: number; date: string; paid: boolean };
type Payments = { orders: Order[]; quotations: Quotation[]; hasMore: boolean; minimumAmount: number };

const money = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' });
const date = new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium' });
const primary = 'min-h-10 rounded-lg bg-red-800 px-4 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-50';
const secondary = 'min-h-10 rounded-lg border border-stone-300 px-4 text-sm font-semibold hover:bg-stone-100 disabled:opacity-50';

async function read<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok || !body.success) throw new Error(body.message || 'Payment details are unavailable.');
  return body.data;
}

export default function CustomerPayments({ slug, reference }: { slug: string; reference?: string }) {
  const path = `${API_URL}/api/whatsapp-orders/customer-pay/${encodeURIComponent(slug)}`;
  const [page, setPage] = useState(1);
  const [payments, setPayments] = useState<Payments>();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState('');
  const [returnStatus, setReturnStatus] = useState<'paid' | 'pending'>();
  const verifiedReference = useRef<string | undefined>(undefined);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    if (reference && page === 1 && verifiedReference.current !== reference) {
      try {
        await read<{ paid: boolean }>(await fetchWithAuth(`${path}/verify-quotation`, {
          method: 'POST', body: JSON.stringify({ reference }), signal,
        }));
        if (!signal?.aborted) {
          verifiedReference.current = reference;
          setReturnStatus('paid');
        }
      } catch {
        if (!signal?.aborted) setReturnStatus('pending');
      }
    }
    if (signal?.aborted) return;
    try {
      const result = await read<Payments>(await fetchWithAuth(`${path}?page=${page}`, { cache: 'no-store', signal }));
      if (!signal?.aborted) {
        setPayments(result);
        setAmounts({});
      }
    } catch (error) {
      if (!signal?.aborted) {
        setPayments(undefined);
        setError(error instanceof Error ? error.message : 'Could not load payments.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, path, reference]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function checkout(kind: 'order' | 'quotation', id: string, amount?: number) {
    if (busy) return;
    setBusy(id);
    setError('');
    try {
      const result = await read<{ url?: string; paid?: boolean }>(await fetchWithAuth(`${path}/${kind}/${encodeURIComponent(id)}`, {
        method: 'POST', body: JSON.stringify({ amount }),
      }));
      if (result.paid) {
        await load();
      } else if (result.url) {
        window.location.assign(result.url);
        return;
      } else {
        throw new Error('Could not open KoraPay checkout.');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not start payment.');
    }
    setBusy(undefined);
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-stone-950">Make a payment</h1>
          <p className="mt-1 text-sm text-stone-600">Pay your DrinksHarbour orders and quotations securely through KoraPay.</p>
        </div>
        <button type="button" className={secondary} disabled={loading || !!busy} onClick={() => void load()}>Refresh balances</button>
      </header>
      {returnStatus && (
        <p role="status" className="rounded-lg bg-stone-100 p-3 text-sm text-stone-800">
          {returnStatus === 'paid'
            ? 'Quotation payment confirmed.'
            : 'We couldn’t confirm this payment yet. If you completed checkout, refresh balances in a moment.'}
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {loading ? <p role="status" className="text-sm text-stone-600">Loading payments…</p> : payments && (
        <>
          <section className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <h2 className="border-b border-stone-200 px-4 py-3 font-semibold">Orders with a balance</h2>
            {!payments.orders.length && <p className="px-4 py-4 text-sm text-stone-600">No unpaid orders on this page.</p>}
            <ul className="divide-y divide-stone-100">
              {payments.orders.map(order => (
                <li key={order.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium">{order.number}</span>
                    <span className="tabular-nums">{money.format(order.balance)} due</span>
                  </div>
                  {order.balance < payments.minimumAmount && (
                    <p className="text-sm text-stone-600">Contact DrinksHarbour to settle this balance. The KoraPay minimum is {money.format(payments.minimumAmount)}.</p>
                  )}
                  <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
                    event.preventDefault();
                    const value = amounts[order.id];
                    void checkout('order', order.id, value ? Number(value) : undefined);
                  }}>
                    <label className="grid gap-1 text-sm text-stone-700">
                      Payment amount (₦)
                      <input type="number" step="0.01" min={payments.minimumAmount} max={order.balance} value={amounts[order.id] ?? ''}
                        placeholder={order.balance.toFixed(2)} disabled={!!busy || order.balance < payments.minimumAmount}
                        onChange={event => setAmounts(current => ({ ...current, [order.id]: event.target.value }))}
                        className="min-h-10 w-full rounded-lg border border-stone-300 px-3" />
                    </label>
                    <button className={primary} disabled={!!busy || order.balance < payments.minimumAmount}>
                      {busy === order.id ? 'Opening checkout…' : amounts[order.id] ? 'Pay this amount' : 'Continue to payment'}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
          <section className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <h2 className="border-b border-stone-200 px-4 py-3 font-semibold">Quotations</h2>
            {!payments.quotations.length && <p className="px-4 py-4 text-sm text-stone-600">No quotations on this page.</p>}
            <ul className="divide-y divide-stone-100">
              {payments.quotations.map(quote => (
                <li key={quote.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="break-all font-medium">WAQ-{quote.id.toUpperCase()}</p>
                    <p className="text-sm text-stone-600">{date.format(new Date(quote.date))} · {money.format(quote.total)}</p>
                  </div>
                  {quote.paid ? <span className="rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">Paid</span> :
                    <button type="button" className={primary} disabled={!!busy} onClick={() => void checkout('quotation', quote.id)}>
                      {busy === quote.id ? 'Opening checkout…' : 'Pay quotation'}
                    </button>}
                </li>
              ))}
            </ul>
          </section>
          {(page > 1 || payments.hasMore) && (
            <div className="flex items-center gap-3">
              <button type="button" className={secondary} disabled={page < 2 || !!busy} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="text-sm">Page {page}</span>
              <button type="button" className={secondary} disabled={!payments.hasMore || !!busy} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
