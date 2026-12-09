import type { DocumentModel } from '@/utils/print/doc-model';
import { requestDocumentExport } from '@/utils/print/document-export';
import { COMPANY, fmtAmt, fmtDate, moneyWords } from '@/utils/print/print-shared';
import { nameCase } from './ui';
import type { Invoice, Quote } from './quote-types';
import type { ProcurementRequest } from './records';
import type { SourcingLine } from './sourcing-types';
import { getCurrencyCode } from '@/lib/currency';

const amount = (value: number) => fmtAmt(value, getCurrencyCode());

function quoteParties(customer: Quote['customer'], heading: string): DocumentModel['parties'] {
  return [{
    heading,
    name: customer.registeredName || customer.fullName,
    lines: [customer.fullName, customer.addressLine1, [customer.city, customer.state].filter(Boolean).join(', '),
      customer.email, customer.phone].filter((line): line is string => Boolean(line)),
  }];
}

function quoteTable(quote: Quote): DocumentModel['table'] {
  return {
    columns: [{ label: 'Product' }, { label: 'Quantity' }, ...['Unit price', 'Discount', 'Tax', 'Total'].map(label => ({ label, align: 'right' as const }))],
    rows: quote.lines.map(line => [
      { text: nameCase(line.substitution?.productName || line.productName), sub: [
        line.substitution?.sizeName || line.sizeName, line.packaging,
        line.substitution && `Alternative for ${nameCase(line.productName)}`,
        !line.substitution && line.requestedName && `Requested as ${nameCase(line.requestedName)}`, line.substitution?.reason,
      ].filter(Boolean).join(' · ') },
      { text: [line.quantity, line.unit].filter(Boolean).join(' ') },
      { text: amount(line.unitPrice) },
      { text: amount(line.discountAmount) },
      { text: amount(line.taxAmount) },
      { text: amount(line.unitPrice * line.quantity - line.discountAmount + line.taxAmount), strong: true },
    ]),
  };
}

export function businessQuoteDocument(quote: Quote): DocumentModel {
  const customer = quote.customer;
  return {
    kind: 'quotation',
    issuerScope: 'platform',
    companyName: COMPANY.name,
    department: 'Business Procurement',
    docTitle: 'Quotation',
    number: quote.reference,
    fileName: `quotation-${quote.reference}.pdf`,
    parties: quoteParties(customer, 'Prepared for'),
    meta: [
      ['Issued', fmtDate(quote.createdAt)],
      ['Valid until', fmtDate(quote.validUntil)],
      ...(quote.estimatedDeliveryDate ? [['Estimated delivery', fmtDate(quote.estimatedDeliveryDate)] as [string, string]] : []),
    ],
    table: quoteTable(quote),
    totals: [
      { label: 'Subtotal', value: amount(quote.subtotal) },
      { label: 'Discount', value: amount(quote.discountTotal) },
      { label: 'Tax', value: amount(quote.taxAmount) },
      { label: 'Delivery', value: amount(quote.shippingFee) },
      { label: 'Packaging', value: amount(quote.packagingFee) },
      { label: 'Total', value: amount(quote.total), variant: 'grand' },
      ...(quote.depositAmount ? [{ label: 'Deposit', value: amount(quote.depositAmount) }] : []),
    ],
    sections: [
      ...(quote.paymentTerms ? [{ title: 'Payment terms', body: quote.paymentTerms }] : []),
      ...(quote.terms ? [{ title: 'Terms and conditions', body: quote.terms }] : []),
    ],
    signatures: [],
  };
}

export function businessInvoiceDocument(invoice: Invoice): DocumentModel {
  const { quote } = invoice;
  return {
    kind: 'invoice',
    issuerScope: 'platform',
    companyName: COMPANY.name,
    department: 'Business Procurement',
    docTitle: 'Invoice',
    number: invoice.invoiceNumber,
    status: invoice.paymentStatus === 'paid' ? 'Paid' : undefined,
    fileName: `${invoice.invoiceNumber}.pdf`,
    parties: quoteParties(quote.customer, 'Bill to'),
    meta: [
      ['Order', invoice.orderNumber],
      ['Quotation reference', quote.reference],
      ['Paid on', fmtDate(invoice.paidAt)],
    ],
    table: quoteTable(quote),
    totals: [
      { label: 'Subtotal', value: amount(quote.subtotal) },
      { label: 'Discount', value: amount(quote.discountTotal) },
      { label: 'Tax', value: amount(quote.taxAmount) },
      { label: 'Delivery', value: amount(quote.shippingFee) },
      { label: 'Packaging', value: amount(quote.packagingFee) },
      { label: 'Total', value: amount(quote.total), variant: 'grand' },
      { label: 'Paid', value: amount(quote.amountPaid) },
      ...(quote.balance > 0 ? [{ label: 'Balance due', value: amount(quote.balance), variant: 'strong' as const }] : []),
    ],
    words: moneyWords(quote.balance > 0 ? quote.balance : quote.total, getCurrencyCode()),
    miniTables: quote.receipts.length ? [{
      title: 'Payments received',
      compact: true,
      columns: [['Paid on', 'left'], ['Reference', 'left'], ['Amount', 'right']],
      rows: quote.receipts.map(receipt => [
        { text: fmtDate(receipt.paidAt) },
        { text: receipt.reference },
        { text: amount(receipt.amount), strong: true },
      ]),
    }] : undefined,
    sections: [],
    signatures: [],
  };
}

function shareWith(quote: Quote, sendPath: string, call: (path: string, method: string, body: unknown) => Promise<unknown>, reload: () => void) {
  return {
    email: quote.customer.email,
    phone: quote.customer.phone,
    async send(channel: 'email' | 'whatsapp', pdf: string) {
      try {
        await call(sendPath, 'POST', { channel, pdf });
      } finally {
        reload();
      }
    },
  };
}

/** One-click print: renders the PDF with auto-print and opens it in a new tab.
 *  Returns false when the browser blocks the popup so callers can fall back
 *  to the export dialog, which keeps a Print PDF link in the page. */
export async function printBusinessDocument(model: DocumentModel): Promise<boolean> {
  const { renderDocument } = await import('@/utils/print/pdf-render');
  const pdf = renderDocument(model).autoPrint();
  const url = URL.createObjectURL(pdf.output('blob'));
  const tab = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return Boolean(tab);
}

/** Renders the PDF and saves it to the user's downloads (no pop-up needed). */
export async function downloadBusinessDocument(model: DocumentModel): Promise<void> {
  const { renderDocument } = await import('@/utils/print/pdf-render');
  renderDocument(model).save(model.fileName);
}

export function downloadBusinessQuotation(quote: Quote): Promise<void> {
  return downloadBusinessDocument(businessQuoteDocument(quote));
}

export function printBusinessQuotation(quote: Quote): Promise<boolean> {
  return printBusinessDocument(businessQuoteDocument(quote));
}

export function printBusinessInvoice(invoice: Invoice): Promise<boolean> {
  return printBusinessDocument(businessInvoiceDocument(invoice));
}

export function openBusinessQuotation(quote: Quote, path: string, call: (path: string, method: string, body: unknown) => Promise<unknown>, reload: () => void) {
  const canSend = ['draft', 'sent'].includes(quote.status) && new Date(quote.validUntil) > new Date();
  requestDocumentExport(businessQuoteDocument(quote), canSend
    ? shareWith(quote, `${path}/${encodeURIComponent(quote._id)}/send`, call, reload)
    : undefined);
}

export function openBusinessInvoice(invoice: Invoice, requestId: string, call: (path: string, method: string, body: unknown) => Promise<unknown>, reload: () => void) {
  const sendPath = `/admin/requests/${encodeURIComponent(requestId)}/quotes/${encodeURIComponent(invoice.quote._id)}/invoice/send`;
  requestDocumentExport(businessInvoiceDocument(invoice), shareWith(invoice.quote, sendPath, call, reload));
}

/** Printable draft quotation built from the Sourcing workspace before a
 *  quotation is issued: priced product lines in order, with section headings
 *  and notes. Delivery and packaging are only priced on the issued quotation. */
/** `deliveryFee` (₦, optional) is the staff-entered draft delivery charge; 0 leaves delivery to the issued quotation. */
export function sourcingQuotationDocument(request: ProcurementRequest, lines: SourcingLine[], now = new Date(), deliveryFee = 0): DocumentModel {
  const delivery = Number.isFinite(deliveryFee) && deliveryFee > 0 ? Math.round(deliveryFee * 100) / 100 : 0;
  const organization = typeof request.organization === 'object' && request.organization ? request.organization : undefined;
  let subtotal = 0;
  let tax = 0;
  let unpriced = 0;
  const blank = { text: '' };
  const rows = lines.map(line => {
    if (line.lineType === 'section') return [{ text: line.requested.name, strong: true }, blank, blank, blank, blank];
    if (line.lineType === 'note') return [{ text: line.requested.name }, blank, blank, blank, blank];
    const sourcing = line.sourcing;
    const alternative = sourcing?.quotes.find(offer => offer.allocatedQuantity && offer.alternativeName);
    const name = sourcing?.quotedName || alternative?.alternativeName || line.requested.name;
    const allocated = sourcing?.quotes.reduce((sum, offer) => sum + (offer.allocatedQuantity || 0), 0) || 0;
    const quantity = allocated || line.requested.quantity;
    const price = sourcing?.proposedUnitPrice || 0;
    const lineTax = Math.round(price * quantity * (sourcing?.taxPercent || 0)) / 100;
    if (price > 0) {
      subtotal += price * quantity;
      tax += lineTax;
    } else unpriced += 1;
    return [
      { text: nameCase(name), sub: [
        alternative?.alternativeSizeName || line.requested.size, line.requested.packaging,
        name !== line.requested.name && `Requested as ${nameCase(line.requested.name)}`,
      ].filter(Boolean).join(' · ') || undefined },
      { text: [quantity, line.requested.unit].filter(Boolean).join(' ') },
      { text: price > 0 ? amount(price) : 'Not priced' },
      { text: price > 0 ? amount(lineTax) : '—' },
      { text: price > 0 ? amount(price * quantity + lineTax) : '—', strong: true },
    ];
  });
  return {
    kind: 'quotation',
    issuerScope: 'platform',
    companyName: COMPANY.name,
    department: 'Business Procurement',
    docTitle: 'Draft Quotation',
    number: request._id,
    fileName: `draft-quotation-${request._id}.pdf`,
    parties: [{
      heading: 'Prepared for',
      name: organization?.registeredName || 'Business customer',
      lines: request.deliveryAddress ? [request.deliveryAddress] : [],
    }],
    meta: [['Prepared', fmtDate(now.toISOString())], ['Status', 'Draft — not yet issued']],
    table: {
      columns: [{ label: 'Product' }, { label: 'Quantity' }, ...['Unit price', 'Tax', 'Total'].map(label => ({ label, align: 'right' as const }))],
      rows,
    },
    totals: [
      { label: 'Subtotal', value: amount(subtotal) },
      { label: 'Tax', value: amount(tax) },
      ...(delivery ? [
        { label: 'Delivery', value: amount(delivery) },
        { label: 'Total before packaging', value: amount(subtotal + tax + delivery), variant: 'grand' as const },
      ] : [
        { label: 'Total before delivery and packaging', value: amount(subtotal + tax), variant: 'grand' as const },
      ]),
    ],
    sections: [
      ...(unpriced ? [{ title: 'Pricing in progress', body: `${unpriced} line${unpriced === 1 ? ' is' : 's are'} not priced yet and excluded from the totals.` }] : []),
      { title: 'Draft quotation', body: delivery
        ? 'Prices are indicative until the quotation is issued. Packaging fees are confirmed on the issued quotation.'
        : 'Prices are indicative until the quotation is issued. Delivery and packaging fees are confirmed on the issued quotation.' },
    ],
    signatures: [],
  };
}

export function downloadSourcingQuotation(request: ProcurementRequest, lines: SourcingLine[], deliveryFee = 0): Promise<void> {
  return downloadBusinessDocument(sourcingQuotationDocument(request, lines, new Date(), deliveryFee));
}
