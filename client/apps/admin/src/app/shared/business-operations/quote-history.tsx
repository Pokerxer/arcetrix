'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { routes } from '@/config/routes';
import { useBusinessAction, useBusinessResource } from './business-api';
import { DataList } from './details';
import QuotePaymentLink from './quote-payment-link';
import QuoteRecordPayment from './quote-record-payment';
import { openBusinessQuotation, printBusinessQuotation } from './business-quote-document';
import type { Quote } from './quote-types';
import { buttonClass, cell, date, Feedback, money, nameCase, panel, Status, Table } from './ui';

export function QuoteHistory({ quotes, path, call, reload }: {
  quotes?: Quote[];
  path: string;
  call: ReturnType<typeof useBusinessResource>['call'];
  reload: () => void;
}) {
  if (!quotes?.length) return null;
  return <section className={`${panel} space-y-4`}>
    <h2 className="text-lg font-semibold">Quotation history</h2>
    {quotes.map((quote) => <QuoteCard key={quote._id} quote={quote} path={path} call={call} reload={reload} />)}
  </section>;
}

function QuoteCard({ quote, path, call, reload }: {
  quote: Quote;
  path: string;
  call: ReturnType<typeof useBusinessResource>['call'];
  reload: () => void;
}) {
  const action = useBusinessAction();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function revealLinkedQuote() {
      const card = ref.current;
      if (!card || window.location.hash !== `#${encodeURIComponent(quote._id)}`) return;
      card.open = true;
      card.scrollIntoView?.({ block: 'start' });
    }
    revealLinkedQuote();
    window.addEventListener('hashchange', revealLinkedQuote);
    return () => window.removeEventListener('hashchange', revealLinkedQuote);
  }, [quote._id]);

  return <details ref={ref} id={quote._id} className="scroll-mt-24 rounded-lg border border-muted p-4" open={!!quote.order || !!quote.paymentReference}>
    <summary className="cursor-pointer">
      <strong>Version {quote.version}</strong><span className="mx-2 text-sm text-gray-600">{money(quote.total)}</span><Status value={quote.status} />
    </summary>
    <div className="mt-4 space-y-4">
      <QuoteLines quote={quote} />
      <DataList rows={[
        ['Reference', quote.reference],
        ['Valid until', date(quote.validUntil)],
        ['Estimated delivery', date(quote.estimatedDeliveryDate)],
        ['Outstanding balance', money(quote.balance)],
        ['Payments recorded', money(quote.amountPaid)],
        ['Deposit', quote.depositAmount ? money(quote.depositAmount) : undefined],
        ['Payment terms', quote.paymentTerms],
        ['Terms', quote.terms],
        ['Customer response', quote.responseReason],
      ]} />
      {!!quote.receipts.length && <ul className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
        {quote.receipts.map((receipt) => <li key={receipt.reference}>{money(receipt.amount)} · {date(receipt.paidAt)} · {receipt.reference}</li>)}
      </ul>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={buttonClass} disabled={action.working} onClick={() => {
          void printBusinessQuotation(quote).then(printed => {
            if (!printed) openBusinessQuotation(quote, path, call, reload);
          });
        }}>Print quote</button>
        <button type="button" className={buttonClass} onClick={() => openBusinessQuotation(quote, path, call, reload)}>
          {['draft', 'sent'].includes(quote.status) ? 'Preview and send quotation' : 'Preview quotation'}
        </button>
        {['draft', 'sent'].includes(quote.status) && <button type="button" className={buttonClass} disabled={action.working} onClick={() => void action.perform(async () => {
          await call(`${path}/${quote._id}/accept`, 'POST', {});
          reload();
        }, 'Quotation marked accepted. Payment can now be taken.')}>{action.working ? 'Marking…' : 'Mark accepted for customer'}</button>}
        {quote.paymentReference && <button type="button" className={buttonClass} disabled={action.working} onClick={() => void action.perform(async () => {
          await call(`${path}/${quote._id}/verify`, 'POST', { reference: quote.paymentReference });
          reload();
        }, 'Payment verified.')}>{action.working ? 'Verifying…' : 'Verify linked payment'}</button>}
        {quote.paymentReference && <button type="button" className={buttonClass} disabled={action.working} onClick={() => void action.perform(async () => {
          await call(`${path}/${quote._id}/reset-rejected-payment`, 'POST', {});
          reload();
        }, 'Rejected payment attempt cleared. A fresh payment can now be started.')}>{action.working ? 'Clearing…' : 'Reset rejected payment'}</button>}
        {quote.order && <Link className={buttonClass} href={routes.eCommerce.orderDetails(quote.order._id)}>Open order {quote.order.orderNumber}</Link>}
        {quote.order && quote.balance === 0 && <Link className={buttonClass} href={`${routes.businessOperations}/requests/${quote.request}/invoice/${quote._id}`}>View invoice</Link>}
        {['accepted', 'awaiting_payment', 'partially_paid'].includes(quote.status) && <>
          <QuotePaymentLink quote={quote} path={path} call={call} />
          <QuoteRecordPayment quote={quote} path={path} call={call} reload={reload} />
        </>}
      </div>
      <Feedback error={action.failure} />
      {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
      {quote.status === 'draft' && <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
        This draft is private to staff. The business sees the quotation on their dashboard once you send it.
      </p>}
    </div>
  </details>;
}

export function QuoteLines({ quote }: { quote: Quote }) {
  return <Table headers={['Product', 'Quantity', 'Price', 'Discount', 'Tax']}>
    {quote.lines.map((line) => <tr key={line.requestItem}>
      <td className={cell}>
        <strong>{nameCase(line.substitution?.productName || line.productName)}</strong>
        <p className="text-gray-600">{[line.substitution?.sizeName || line.sizeName, line.packaging].filter(Boolean).join(' · ')}</p>
        {line.substitution && <p className="text-gray-600">Substitutes {nameCase(line.productName)}{line.substitution.reason && ` · ${line.substitution.reason}`}</p>}
      </td>
      <td className={cell}>{line.quantity} {line.unit}</td>
      <td className={cell}>{money(line.unitPrice)}</td>
      <td className={cell}>{money(line.discountAmount)}</td>
      <td className={cell}>{money(line.taxAmount)}</td>
    </tr>)}
  </Table>;
}
