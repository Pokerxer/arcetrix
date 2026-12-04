'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Notice, BusinessArea, businessButton, quietButton } from './BusinessUI';
import { businessFetch, errorMessage, jsonOptions } from './business-api';
import { businessLabel, naira } from './business-types';
import type { BusinessInvoice, BusinessQuote } from './business-quote-types';
import QuoteDocument from './QuoteDocument';

const decisionRoles = ['owner', 'admin', 'procurement_manager', 'finance_approver'];
const paymentRoles = ['owner', 'admin', 'accountant', 'finance_approver'];
const chargeable = ['accepted', 'awaiting_payment', 'partially_paid'];
const referencePattern = /^dhm-[a-f0-9]{46}$/;

export default function QuoteActions({ initial, role, approved, path, returnReference, onRefresh }: {
  initial: BusinessQuote; role: string; approved: boolean; path: string; returnReference: string | null; onRefresh: () => void;
}) {
  const [quote, setQuote] = useState(initial);
  const [invoice, setInvoice] = useState<BusinessInvoice>();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [ageVerified, setAgeVerified] = useState(false);
  const [acceptSubstitutions, setAcceptSubstitutions] = useState(false);
  const [message, setMessage] = useState<{ message: string; error?: boolean }>();
  const tried = useRef('');
  const working = useRef(false);
  const printable = useRef<HTMLDivElement>(null);
  const substitutes = quote.lines.some(line => line.substitution);
  const canDecide = approved && quote.status === 'sent' && decisionRoles.includes(role);
  const canVerify = paymentRoles.includes(role);
  const canPay = approved && canVerify && chargeable.includes(quote.status) && quote.balance > 0;

  const run = useCallback(async (action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setMessage(undefined);
    setBusy(true);
    try { await action(); }
    catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
    finally { setBusy(false); working.current = false; }
  }, []);

  const verify = useCallback((reference: string) => run(async () => {
    const updated = await businessFetch<BusinessQuote>(`${path}/verify`, jsonOptions('POST', { reference }));
    setQuote(updated);
    setMessage({ message: updated.balance > 0 ? 'Payment verified. The remaining balance is shown below.' : 'Payment verified. Your business order and invoice are available.' });
  }), [path, run]);

  useEffect(() => {
    if (!canVerify || !returnReference || !referencePattern.test(returnReference)
      || tried.current === returnReference || quote.receipts.some(receipt => receipt.reference === returnReference)) return;
    tried.current = returnReference;
    void verify(returnReference);
  }, [canVerify, quote.receipts, returnReference, verify]);

  function respond(action: 'accept' | 'reject' | 'revise') {
    if (action === 'revise' && !reason.trim()) {
      setMessage({ message: 'Describe what you would like us to revise.', error: true });
      return;
    }
    if (action === 'reject' && !window.confirm('Decline this quotation? This will close the current offer.')) return;
    void run(async () => {
      const updated = await businessFetch<BusinessQuote>(`${path}/respond`, jsonOptions('POST', { action, reason, ageVerified, acceptSubstitutions }));
      setQuote(updated);
      onRefresh();
    });
  }

  function pay(installment: 'deposit' | 'balance') {
    void run(async () => {
      const result = await businessFetch<{ authorizationUrl: string }>(`${path}/payment`, jsonOptions('POST', { installment }));
      const checkout = new URL(result.authorizationUrl);
      if (checkout.protocol !== 'https:') throw new Error('KoraPay did not return a secure checkout link.');
      window.location.assign(checkout.href);
    });
  }

  function payFromWallet() {
    void run(async () => {
      const result = await businessFetch<{ paid: boolean; quote: BusinessQuote }>(`${path}/payment`, jsonOptions('POST', { method: 'wallet' }));
      setQuote(result.quote);
      onRefresh();
      setMessage({ message: result.paid
        ? 'Wallet payment confirmed. Your business order and invoice are available.'
        : 'Wallet payment recorded.' });
    });
  }

  function print() {
    const target = printable.current;
    if (!target) return;
    target.dataset.businessPrint = 'true';
    try { window.print(); }
    finally { delete target.dataset.businessPrint; }
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 sm:px-4">
      <div className="min-w-0">
        <p className="text-xs text-zinc-600">Quotation status</p>
        <p className="font-semibold">{businessLabel(quote.status)}</p>
      </div>
      <div className="min-w-0">
        <p className="text-xs text-zinc-600">Balance due</p>
        <p className="break-words font-semibold tabular-nums">{naira.format(quote.balance)}</p>
      </div>
    </div>
    {message && <Notice {...message} />}
    {!approved && (quote.status === 'sent' || chargeable.includes(quote.status)) && <Notice message="An approved business account is required to respond to this quotation or start payment." />}
    <div ref={printable}><QuoteDocument quote={invoice?.quote || quote} invoice={invoice} /></div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={quietButton} onClick={print}>Print or save {invoice ? 'invoice' : 'quotation'} as PDF</button>
      {quote.status === 'paid' && !invoice && <button type="button" className={quietButton} disabled={busy} onClick={() => run(async () => {
        setInvoice(await businessFetch<BusinessInvoice>(`${path}/invoice`));
      })}>View invoice</button>}
      {quote.order?.orderNumber && <a className={quietButton} href="#request-progress">Track order</a>}
      {invoice && <button type="button" className={quietButton} onClick={() => setInvoice(undefined)}>Show quotation</button>}
    </div>
    {canDecide && <div className="space-y-3 rounded-xl border border-zinc-200 p-3 sm:p-4">
      <h3 className="font-semibold">Respond to this quotation</h3>
      <BusinessArea label="Notes or changes you’d like us to make" value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} />
      <label className="flex min-h-11 items-center gap-3 text-sm"><input className="size-4 shrink-0 accent-[#b20202]" type="checkbox" checked={ageVerified} onChange={event => setAgeVerified(event.target.checked)} /> I am 18 or older and eligible to purchase alcoholic beverages.</label>
      {substitutes && <label className="flex min-h-11 items-center gap-3 text-sm"><input className="size-4 shrink-0 accent-[#b20202]" type="checkbox" checked={acceptSubstitutions} onChange={event => setAcceptSubstitutions(event.target.checked)} /> I approve the substitutions marked in this quote.</label>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={businessButton} disabled={busy || !ageVerified || (substitutes && !acceptSubstitutions)} onClick={() => respond('accept')}>Accept quotation</button>
        <button type="button" className={quietButton} disabled={busy} onClick={() => respond('revise')}>Request a revision</button>
        <button type="button" className={quietButton} disabled={busy} onClick={() => respond('reject')}>Decline quotation</button>
      </div>
    </div>}
    {(canPay || (canVerify && chargeable.includes(quote.status) && quote.paymentReference)) && <div className="space-y-3 border-t border-zinc-200 pt-4">
      <h3 className="font-semibold">Payment</h3>
      <div className="flex flex-wrap gap-2">
        {canPay && <button type="button" className={businessButton} disabled={busy} onClick={payFromWallet}>Pay {naira.format(quote.balance)} from DH Wallet</button>}
        {canPay && quote.amountPaid === 0 && quote.depositAmount > 0 && <button type="button" className={quietButton} disabled={busy} onClick={() => pay('deposit')}>Pay deposit {naira.format(quote.depositAmount)}</button>}
        {canPay && <button type="button" className={quietButton} disabled={busy} onClick={() => pay('balance')}>Pay {quote.amountPaid ? 'balance' : 'in full'} {naira.format(quote.balance)} online</button>}
        {quote.paymentReference && <button type="button" className={quietButton} disabled={busy} onClick={() => verify(quote.paymentReference!)}>Verify existing payment</button>}
      </div>
      <p className="text-xs text-zinc-600">Large orders: fund the DH Wallet in smaller amounts and pay from it, or send a bank transfer and DrinksHarbour will confirm it.</p>
    </div>}
    {busy && <p role="status" className="text-sm">Processing quotation action…</p>}
  </div>;
}
