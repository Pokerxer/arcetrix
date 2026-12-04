import type { Order } from '@/services/order.service';
import type { DocumentModel } from './doc-model';
import { fmtAmt, fmtDate } from './print-shared';

type PaymentOrder = Pick<Order, '_id' | 'status' | 'paymentStatus' | 'paymentMethod' |
  'paymentDetails' | 'paymentReference' | 'paidAt' | 'invoice' | 'totalAmount' | 'whatsappPaymentReceipts'>;

const label = (value?: string) => value?.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
const providerLabel = (value?: string) => value === 'korapay' ? 'KoraPay' : label(value);

function paymentUrl(order: PaymentOrder) {
  if (!order.invoice?.token || !order.invoice.paymentReference) return undefined;
  try {
    const base = new URL(process.env.NEXT_PUBLIC_PLATFORM_URL || 'https://drinksharbour.com');
    if (!['http:', 'https:'].includes(base.protocol)) return undefined;
    const url = new URL(`/invoice/${encodeURIComponent(order._id)}`, base);
    url.searchParams.set('token', order.invoice.token);
    return url.href;
  } catch {
    return undefined;
  }
}

export function invoicePaymentDetails(order: PaymentOrder, currency: string) {
  const paid = order.paymentStatus === 'paid';
  const refunded = ['refunded', 'partially_refunded'].includes(order.paymentStatus);
  const collectible = order.paymentStatus === 'pending' && !['cancelled', 'failed', 'refunded'].includes(order.status);
  const receipts = order.whatsappPaymentReceipts || [];
  const receivedMinor = paid ? Math.round(order.totalAmount * 100) : receipts.reduce(
    (sum, receipt) => sum + Math.round(receipt.amount * 100), 0);
  const balance = Math.max(0, Math.round(order.totalAmount * 100) - receivedMinor) / 100;
  const showBalance = collectible || paid;
  const status = paid ? 'Paid' : refunded ? label(order.paymentStatus)
    : order.status === 'cancelled' ? 'Cancelled' : !collectible ? 'Payment unavailable'
    : receivedMinor > 0 ? 'Partially paid' : 'Unpaid';
  const url = collectible && balance > 0 ? paymentUrl(order) : undefined;
  const reference = order.paymentDetails?.transactionId || order.paymentDetails?.reference || order.paymentReference;
  const paymentDate = order.paymentDetails?.paidAt || order.paidAt;
  const history = receipts.length ? receipts : paid ? [{
    reference, paidAt: paymentDate, amount: order.totalAmount,
    channel: order.paymentDetails?.channel || order.paymentMethod, method: order.paymentDetails?.method,
  }] : [];
  const section: DocumentModel['sections'][number] | undefined = collectible && balance > 0 ? {
    title: 'How to pay',
    body: url ? 'Pay the balance through the online invoice.' : 'Email support@drinksharbour.com with your invoice number for a payment link.',
    compact: true,
    ...(url ? { link: { label: 'Open online invoice', url } } : {}),
  } : undefined;
  const historyTable: DocumentModel['miniTables'] = history.length ? [{
    title: 'Payments received',
    compact: true,
    columns: [['Date', 'left'], ['Transaction reference', 'left'], ['Payment method', 'left'], ['Amount', 'right']],
    rows: history.map(receipt => [
      { text: fmtDate(receipt.paidAt) },
      { text: ('transactionId' in receipt ? receipt.transactionId : undefined) || receipt.reference || '—' },
      { text: [providerLabel(receipt.method), label(receipt.channel)].filter(Boolean).join(' · ') || '—' },
      { text: fmtAmt(receipt.amount, currency), strong: true },
    ]),
  }] : undefined;
  return { status, section, historyTable, balance, amountReceived: receivedMinor / 100, showBalance };
}
