// WhatsApp order documents (quotation / invoice) mapped onto the shared
// DocumentModel pipeline. The order was taken over WhatsApp by platform staff
// (manual intake) and may carry `printLines` — the presentation layout the
// builder saved (sections / notes / per-line descriptions, with productIndex
// pointing into `items`). Sections and notes are presentation-only: they never
// affect the money, only how the document reads.
import type { Order, OrderItem } from '@/services/order.service';
import { orderService } from '@/services/order.service';
import type { WhatsAppQuotation } from '@/services/whatsapp-order.service';
import type { DocumentModel, DocCell } from './doc-model';
import { COMPANY, fmtAmt, fmtDate, moneyWords } from './print-shared';
import { invoicePaymentDetails } from './whatsapp-invoice-payment';
import { requestDocumentExport } from './document-export';
import { getCurrencyCode } from '@/lib/currency-ngn';

export type WhatsappDocVariant = 'quotation' | 'invoice';

const platformContact = {
  city: 'Abuja, Nigeria',
  email: 'support@drinksharbour.com',
  phone: '+234 700 374 6570',
};

/** One saved presentation line — mirrors Order.printLines on the server. */
export interface OrderPrintLine {
  lineType: 'product' | 'section' | 'note';
  name: string;
  description: string;
  productIndex: number | null;
}

/** Order plus the optional presentation layout (manual WhatsApp orders). */
type OrderDocumentData = Pick<Order,
  '_id' | 'status' | 'paidAt' | 'paymentReference' | 'items' | 'orderNumber' | 'createdAt' | 'shippingAddress' | 'currency' |
  'paymentStatus' | 'paymentDetails' | 'paymentMethod' | 'invoice' |
  'subtotal' | 'discountTotal' | 'shippingFee' | 'totalAmount' | 'whatsappPaymentReceipts'
> & { printLines?: OrderPrintLine[] | null };
export type PrintableOrder = Order & Pick<OrderDocumentData, 'printLines'>;

/** Line total: prefer the server-snapshotted subtotal, fall back to unit × qty. */
function lineTotal(item: OrderItem): number {
  return item.itemSubtotal ?? item.priceAtPurchase * item.quantity;
}

/**
 * Running subtotal per section line, keyed by its position in printLines —
 * the same walk the builder table does: product lines after a section count
 * into it until the next section starts.
 */
function sectionSubtotals(
  order: OrderDocumentData
): Map<number, number> {
  const map = new Map<number, number>();
  if (!order.printLines) return map;
  let running: { at: number; total: number } | null = null;
  for (let i = 0; i < order.printLines.length; i++) {
    const pl = order.printLines[i];
    if (pl.lineType === 'section') {
      if (running) map.set(running.at, running.total);
      running = { at: i, total: 0 };
    } else if (pl.lineType === 'product' && running) {
      const item = order.items?.[pl.productIndex ?? -1];
      if (item) running.total += lineTotal(item);
    }
  }
  if (running) map.set(running.at, running.total);
  return map;
}

/** One product row: name (+ per-line note), size, qty, unit price, total. */
function productRow(
  item: OrderItem,
  description: string | undefined,
  currency: string
): DocCell[] {
  const sub = description?.trim() || undefined;
  return [
    { text: item.productName || item.product?.name || '—', sub },
    { text: item.size?.displayName || '—' },
    { text: String(item.quantity) },
    { text: fmtAmt(item.priceAtPurchase, currency) },
    { text: fmtAmt(lineTotal(item), currency), strong: true },
  ];
}

/**
 * Build the printable document. With printLines the table renders sections
 * (with running subtotals), interleaved notes and per-line descriptions;
 * without it the items list prints plainly.
 */
export function buildWhatsappOrderDoc(
  order: OrderDocumentData,
  variant: WhatsappDocVariant
): DocumentModel {
  const isInvoice = variant === 'invoice';
  const forBusiness = (order as { customerType?: string }).customerType === 'business';
  const customer = order.shippingAddress ?? {};
  const currency = order.currency ?? getCurrencyCode();
  const items = order.items ?? [];
  const payment = isInvoice ? invoicePaymentDetails(order, currency) : undefined;

  // ── Rows ─────────────────────────────────────────────────────────────────
  const rows: DocumentModel['table']['rows'] = [];
  if (order.printLines?.length) {
    const subtotals = sectionSubtotals(order);
    order.printLines.forEach((pl, i) => {
      if (pl.lineType === 'section') {
        const sub = subtotals.get(i);
        rows.push([
          { text: pl.name || 'Section', strong: true },
          ...Array.from({ length: 3 }, () => ({ text: '' })),
          { text: sub ? fmtAmt(sub, currency) : '' },
        ]);
      } else if (pl.lineType === 'note') {
        rows.push([
          { text: pl.description || pl.name || '', sub: 'Note' },
          ...Array.from({ length: 4 }, () => ({ text: '' })),
        ]);
      } else {
        const item = items[pl.productIndex ?? -1];
        if (item) rows.push(productRow(item, pl.description, currency));
      }
    });
  } else {
    for (const item of items) rows.push(productRow(item, undefined, currency));
  }

  // ── Totals ───────────────────────────────────────────────────────────────
  const totals: DocumentModel['totals'] = [
    { label: `Items Total (${items.length})`, value: fmtAmt(order.subtotal, currency) },
    ...(order.discountTotal > 0
      ? [{ label: 'Discount', value: `−${fmtAmt(order.discountTotal, currency)}`, color: '#dc2626' }]
      : []),
    ...(order.shippingFee > 0
      ? [{ label: 'Delivery', value: fmtAmt(order.shippingFee, currency) }]
      : []),
    { label: 'Total', value: fmtAmt(order.totalAmount, currency), variant: payment?.showBalance ? 'strong' : 'grand' },
    ...(payment?.showBalance ? [
      { label: 'Received', value: fmtAmt(payment.amountReceived, currency) },
      { label: 'Balance due', value: fmtAmt(payment.balance, currency), variant: 'grand' as const },
    ] : []),
  ];

  const amountInWords = moneyWords(payment?.showBalance && payment.balance > 0 ? payment.balance : order.totalAmount, currency);
  const sections: DocumentModel['sections'] = isInvoice
    ? [{ title: 'Amount in words', body: amountInWords, compact: true }]
    : [{ title: 'Order Source', body: forBusiness
      ? 'Procurement order taken by the DrinksHarbour Business team for a customer that is not yet registered.'
      : 'Order taken via WhatsApp by the DrinksHarbour team.' }];
  if (payment?.section) sections.push(payment.section);

  const parties: DocumentModel['parties'] = [
    {
      heading: 'Issued by',
      name: COMPANY.name,
      lines: [platformContact.city, 'drinksharbour.com', platformContact.email, platformContact.phone],
    },
    {
      heading: isInvoice ? 'Bill To (Customer)' : 'Prepared For',
      name: customer.fullName || 'Customer',
      lines: [
        customer.addressLine1 ?? '',
        [customer.city, customer.state, customer.country].filter(Boolean).join(', '),
        customer.phone ?? '',
        customer.email ?? '',
      ].filter(Boolean),
    },
  ];

  return {
    kind: isInvoice ? 'invoice' : 'quotation',
    companyName: COMPANY.name,
    issuerScope: 'platform',
    head: platformContact,
    department: forBusiness ? 'Business Procurement' : 'Marketplace Orders',
    docTitle: isInvoice ? 'Invoice' : 'Quotation',
    number: order.orderNumber,
    status: payment?.status ?? 'Order Placed',
    parties,
    meta: [
      ['Order Date', fmtDate(order.createdAt)],
      ['Currency', currency],
      ['Source', forBusiness ? 'Business intake' : 'WhatsApp'],
    ],
    table: {
      columns: [
        { label: 'Product' },
        { label: 'Size' },
        { label: 'Qty', align: 'center' },
        { label: 'Unit Price', align: 'right' },
        { label: 'Total', align: 'right' },
      ],
      rows,
    },
    totals,
    words: isInvoice ? undefined : amountInWords,
    miniTables: payment?.historyTable,
    sections,
    signatures: [
      { role: 'Authorised by (DrinksHarbour)' },
      { role: 'Accepted by (Customer)' },
    ],
    fileName: `${isInvoice ? 'Invoice' : 'Quotation'} ${order.orderNumber}.pdf`,
  };
}

/** Pre-order quotation shares the order document layout and export controls. */
export function buildSavedWhatsappQuotationDoc(quote: WhatsAppQuotation): DocumentModel {
  const items: OrderItem[] = [];
  const printLines: OrderPrintLine[] = quote.lines.map(line => {
    const productIndex = line.lineType === 'product' ? items.length : null;
    if (productIndex !== null) {
      const priceAtPurchase = line.unitPrice ?? 0;
      const quantity = line.quantity ?? 0;
      items.push({
        product: null, productName: line.productName, quantity, priceAtPurchase,
        itemSubtotal: Math.round(priceAtPurchase * 100) * quantity / 100,
        size: line.sizeName ? { _id: '', displayName: line.sizeName } : null,
      });
    }
    return {
      lineType: line.lineType, name: line.productName || line.description || '',
      description: line.description || '', productIndex,
    };
  });

  const number = quote._id ? `WAQ-${quote._id.toUpperCase()}` : 'Draft';
  const doc = buildWhatsappOrderDoc({
    _id: quote._id, status: 'pending', items, printLines, orderNumber: number, createdAt: quote.createdAt,
    shippingAddress: quote.customer, subtotal: quote.subtotal, discountTotal: 0,
    shippingFee: quote.shippingFee ?? 0, totalAmount: quote.total,
    paymentStatus: 'pending', paymentMethod: 'bank_transfer', currency: getCurrencyCode(),
  }, 'quotation');
  return {
    ...doc,
    status: quote._id ? 'Quotation' : 'Draft quotation',
    meta: [['Quotation Date', fmtDate(quote.createdAt)], ['Currency', 'NGN'], ['Source', 'WhatsApp']],
    totals: [
      { label: `Items Total (${items.length})`, value: fmtAmt(quote.subtotal, getCurrencyCode()) },
      {
        label: 'Delivery',
        value: quote.shippingFee === null ? 'To be confirmed' : fmtAmt(quote.shippingFee, getCurrencyCode()),
      },
      {
        label: quote.shippingFee === null ? 'Total excluding delivery' : 'Total',
        value: fmtAmt(quote.total, getCurrencyCode()), variant: 'grand',
      },
    ],
    sections: [{ title: 'Quotation', body: 'Prices, availability and delivery are confirmed when the order is placed.' }],
  };
}

export function printWhatsappQuotation(quote: WhatsAppQuotation) {
  requestDocumentExport(buildSavedWhatsappQuotationDoc(quote));
}

export function previewWhatsappOrderDocument(order: PrintableOrder, variant: WhatsappDocVariant) {
  requestDocumentExport(buildWhatsappOrderDoc(order, variant));
}

/** Fetch the order and hand the document to the globally hosted export dialog. */
export async function printOrderDocuments(
  orderId: string,
  token: string,
  variant: WhatsappDocVariant
): Promise<void> {
  const order = await orderService.getOrder(token, orderId);
  previewWhatsappOrderDocument(order, variant);
}
