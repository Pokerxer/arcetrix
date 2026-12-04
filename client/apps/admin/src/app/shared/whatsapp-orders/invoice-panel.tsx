'use client';

import { useEffect, useState } from 'react';
import {
  PiArrowSquareOut, PiCopy, PiFileText, PiPrinter, PiWhatsappLogo,
} from 'react-icons/pi';
import { formatCurrency, shortDate } from '@/app/shared/ecommerce/order/order-view/format';
import { useAuthorization } from '@/hooks/use-authorization';
import type { Order } from '@/services/order.service';
import { whatsappOrderService } from '@/services/whatsapp-order.service';
import { previewWhatsappOrderDocument } from '@/utils/print/whatsapp-order-print';

const publicMarketplaceOrigin = 'https://www.drinksharbour.com';
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-muted px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50';

export default function WhatsAppInvoicePanel({ order, onUpdate }: { order: Order; onUpdate?: (order: Order) => void }) {
  const { user } = useAuthorization();
  const token = user?.token || '';
  const canIssue = user?.role === 'super_admin';
  const [busy, setBusy] = useState<'issue' | 'replace' | 'generate' | 'verify'>();
  const [transactionId, setTransactionId] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState<string>();
  const [reusableUrl, setReusableUrl] = useState<string>();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const [issued, setIssued] = useState<{ url: string; reference?: string; date: string }>();
  useEffect(() => {
    if (window.location.hash === '#whatsapp-invoice') {
      document.getElementById('whatsapp-invoice')?.scrollIntoView?.();
    }
  }, []);

  const { invoice, paymentStatus } = order;
  const customerUrl = issued?.url ?? (invoice?.token
    ? new URL(`/invoice/${encodeURIComponent(order._id)}?token=${encodeURIComponent(invoice.token)}`, publicMarketplaceOrigin).href
    : undefined);
  const reference = issued?.reference || invoice?.paymentReference || order.paymentReference;
  const issuedOn = shortDate(issued?.date ?? invoice?.issuedAt);
  const paid = paymentStatus === 'paid';
  const receipts = order.whatsappPaymentReceipts || [];
  const amountPaidMinor = paid ? Math.round(order.totalAmount * 100) : receipts
    .reduce((sum, receipt) => sum + Math.round(receipt.amount * 100), 0);
  const balance = Math.max(0, Math.round(order.totalAmount * 100) - amountPaidMinor) / 100;
  const refundableStatus = ['refunded', 'partially_refunded'].includes(paymentStatus);
  const canSend = canIssue && paymentStatus === 'pending' && !['cancelled', 'failed', 'refunded'].includes(order.status);
  const status = paid ? 'Paid' : refundableStatus ? (paymentStatus === 'refunded' ? 'Refunded' : 'Partially refunded')
    : amountPaidMinor > 0 ? 'Partially paid' : customerUrl ? 'Awaiting payment' : 'Not issued';

  async function issue(force: boolean) {
    setBusy(force ? 'replace' : 'issue');
    setFeedback(undefined);
    try {
      const result = await whatsappOrderService.issueInvoice(token, order._id, force);
      if (result.customerPaymentUrl) setReusableUrl(result.customerPaymentUrl);
      if (result.invoiceUrl) setIssued({
        url: result.invoiceUrl,
        reference: result.reference,
        date: result.resendOnly && invoice?.issuedAt ? invoice.issuedAt : new Date().toISOString(),
      });
      if (result.invoice) onUpdate?.({ ...order, invoice: result.invoice });
      setFeedback({ text: result.resendOnly ? 'Invoice link sent again.' : 'Invoice issued and link sent to the customer.' });
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : 'Could not issue the invoice.' });
    } finally {
      setBusy(undefined);
    }
  }

  async function handleKorapay(action: 'generate' | 'verify') {
    setBusy(action);
    setFeedback(undefined);
    try {
      if (action === 'verify') {
        const { payment } = await whatsappOrderService.verifyKorapayPayment(token, order._id, transactionId.trim());
        onUpdate?.({ ...order, ...payment });
        setCheckoutUrl(undefined);
        setFeedback({ text: payment.paymentStatus === 'paid'
          ? 'KoraPay verified the payment and the order is marked paid.'
          : 'KoraPay payment verified and applied to the order balance.' });
      } else {
        const result = await whatsappOrderService.generateKorapayLink(token, order._id);
        const url = result.customerPaymentUrl ?? result.authorizationUrl;
        if (!url) throw new Error('KoraPay did not return a checkout link.');
        setReusableUrl(result.customerPaymentUrl);
        setCheckoutUrl(result.customerPaymentUrl ? undefined : url);
        if (result.invoiceUrl) setIssued({ url: result.invoiceUrl, reference: result.reference,
          date: result.resendOnly && invoice?.issuedAt ? invoice.issuedAt : new Date().toISOString() });
        if (result.invoice) onUpdate?.({ ...order, invoice: result.invoice });
        setFeedback({ text: result.customerPaymentUrl ? 'Reusable customer link ready to copy.' : 'KoraPay payment link ready to copy.' });
      }
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : 'KoraPay request failed.' });
    } finally {
      setBusy(undefined);
    }
  }

  async function copyLink(url: string, label = 'Invoice link') {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback({ text: `${label} copied.` });
    } catch {
      setFeedback({ error: true, text: 'Could not copy the link. Open the link to copy its address.' });
    }
  }

  return (
    <section id="whatsapp-invoice" aria-labelledby="whatsapp-invoice-title"
      className="my-6 scroll-mt-24 overflow-hidden rounded-xl border border-muted bg-white print:hidden">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-muted bg-gray-50 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-green-100 text-green-700">
            <PiWhatsappLogo size={22} aria-hidden />
          </span>
          <div>
            <h3 id="whatsapp-invoice-title" className="text-base font-semibold text-gray-900">WhatsApp invoice</h3>
            <p className="text-sm text-gray-500">DrinksHarbour · {order.orderNumber}</p>
          </div>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${paid
          ? 'bg-green-100 text-green-800'
          : customerUrl && !refundableStatus ? 'bg-amber-100 text-amber-900' : 'bg-gray-200 text-gray-700'}`}>
          {status}
        </span>
      </header>

      <div className="grid divide-y divide-gray-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="space-y-3 p-4 sm:px-6">
          <dl>
            <dt className="text-sm text-gray-500">Invoice total</dt>
            <dd className="mt-0.5 text-2xl font-semibold tabular-nums text-gray-900">{formatCurrency(order.totalAmount, order.currency)}</dd>
            {receipts.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <div><dt className="inline text-gray-500">Received </dt><dd className="inline font-medium">{formatCurrency(amountPaidMinor / 100, order.currency)}</dd></div>
                <div><dt className="inline text-gray-500">Balance due </dt><dd className="inline font-semibold">{formatCurrency(balance, order.currency)}</dd></div>
              </div>
            )}
          </dl>
          {receipts.length > 0 && (
            <ul className="divide-y divide-gray-100 rounded-lg border border-muted px-3 text-xs">
              {receipts.map(receipt => (
                <li key={receipt.reference} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 break-all text-gray-600">{receipt.transactionId || receipt.reference}</span>
                  <span className="shrink-0 font-medium">{formatCurrency(receipt.amount, order.currency)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={() => previewWhatsappOrderDocument(order, 'invoice')}>
              <PiPrinter size={17} aria-hidden /> Print invoice
            </button>
            <button type="button" className={secondary} onClick={() => previewWhatsappOrderDocument(order, 'quotation')}>
              <PiFileText size={17} aria-hidden /> Print quotation
            </button>
          </div>
        </div>

        <div className="min-w-0 space-y-3 p-4 sm:px-6">
          <h4 className="text-sm font-semibold text-gray-900">Customer invoice link</h4>
          {customerUrl ? (
            <div className="flex flex-wrap gap-2">
              <a className={secondary} href={customerUrl} target="_blank" rel="noreferrer">
                <PiArrowSquareOut size={16} aria-hidden /> Open invoice
              </a>
              <button type="button" className={secondary} onClick={() => void copyLink(customerUrl)}>
                <PiCopy size={16} aria-hidden /> Copy link
              </button>
            </div>
          ) : <p className="text-sm text-gray-500">{canSend ? 'Issue the invoice to send the customer a payment link.' : 'No customer invoice link available.'}</p>}
          {(issuedOn || reference) && (
            <dl className="space-y-1 text-xs text-gray-600">
              {issuedOn && <div><dt className="inline font-medium">Issued </dt><dd className="inline">{issuedOn}</dd></div>}
              {reference && <div><dt className="inline font-medium">Payment reference </dt><dd className="inline break-all font-mono">{reference}</dd></div>}
            </dl>
          )}
          {canSend && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={customerUrl ? secondary : primary} disabled={!token || Boolean(busy)} onClick={() => void issue(false)}>
                {busy === 'issue' ? 'Sending…' : customerUrl ? 'Resend link' : 'Issue and send invoice'}
              </button>
              {customerUrl && !reusableUrl && (
                <button type="button" className={secondary} disabled={!token || Boolean(busy)} onClick={() => void issue(true)}>
                  {busy === 'replace' ? 'Replacing…' : 'Replace expired link'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {canSend && (
        <div className="space-y-3 border-t border-muted p-4 sm:px-6">
          <h4 className="text-sm font-semibold text-gray-900">KoraPay payment</h4>
          <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
            event.preventDefault();
            if (token && !busy && transactionId.trim()) void handleKorapay('verify');
          }}>
            <label className="grid min-w-0 flex-1 gap-1 text-sm text-gray-700">
              Transaction ID or reference
              <input className="min-h-10 rounded-lg border border-muted px-3" value={transactionId}
                placeholder="KPY-PAY-…" maxLength={128} onChange={event => setTransactionId(event.target.value)} />
            </label>
            <button type="submit" className={secondary} disabled={!token || !transactionId.trim() || Boolean(busy)}>
              {busy === 'verify' ? 'Verifying…' : 'Verify payment'}
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={!token || Boolean(busy)} onClick={() => void handleKorapay('generate')}>
              {busy === 'generate' ? 'Preparing link…' : 'Generate KoraPay payment link'}
            </button>
            {reusableUrl && (
              <button type="button" className={secondary} onClick={() => void copyLink(reusableUrl, 'Reusable customer link')}>
                <PiCopy size={16} aria-hidden /> Copy customer payment link
              </button>
            )}
            {checkoutUrl && (
              <button type="button" className={secondary} onClick={() => void copyLink(checkoutUrl, 'KoraPay payment link')}>
                <PiCopy size={16} aria-hidden /> Copy KoraPay link
              </button>
            )}
          </div>
        </div>
      )}
      {feedback && (
        <p role={feedback.error ? 'alert' : 'status'} className={`border-t border-muted px-4 py-3 text-sm sm:px-6 ${feedback.error ? 'text-red-700' : 'text-green-700'}`}>
          {feedback.text}
        </p>
      )}
    </section>
  );
}
