'use client';

import { useBusinessResource } from './business-api';
import { openBusinessInvoice, printBusinessInvoice } from './business-quote-document';
import { DataList } from './details';
import { QuoteLines } from './quote-history';
import type { Invoice } from './quote-types';
import { buttonClass, date, Feedback, Heading, money, panel, primary } from './ui';

export default function BusinessInvoice({ requestId, quoteId }: { requestId: string; quoteId: string }) {
  const resource = useBusinessResource<Invoice>(`/admin/requests/${requestId}/quotes/${quoteId}/invoice`);
  const invoice = resource.data?.data;
  if (!invoice) return <Feedback busy={resource.busy} error={resource.error} retry={resource.reload} />;
  const { quote } = invoice;

  return <article className={`${panel} mx-auto max-w-4xl space-y-6 print:border-0`}>
    <div className="flex flex-wrap justify-between gap-4">
      <Heading title="DrinksHarbour Business">Invoice {invoice.invoiceNumber}</Heading>
      <div className="flex h-fit flex-wrap gap-2 print:hidden">
        <button type="button" className={buttonClass} onClick={() => { void printBusinessInvoice(invoice); }}>Print invoice</button>
        <button type="button" className={primary} onClick={() => openBusinessInvoice(invoice, requestId, resource.call, resource.reload)}>
          Save or send invoice
        </button>
      </div>
    </div>
    <DataList rows={[
      ['Business customer', quote.customer.registeredName],
      ['Order', invoice.orderNumber],
      ['Delivery address', [quote.customer.addressLine1, quote.customer.city, quote.customer.state].filter(Boolean).join(', ')],
      ['Paid on', date(invoice.paidAt)],
    ]} />
    <QuoteLines quote={quote} />
    <DataList rows={[
      ['Subtotal', money(quote.subtotal)],
      ['Discount', money(quote.discountTotal)],
      ['Tax', money(quote.taxAmount)],
      ['Packaging', money(quote.packagingFee)],
      ['Delivery', money(quote.shippingFee)],
      ['Total', money(quote.total)],
      ['Paid', money(quote.amountPaid)],
      ['Balance', money(quote.balance)],
    ]} />
  </article>;
}
