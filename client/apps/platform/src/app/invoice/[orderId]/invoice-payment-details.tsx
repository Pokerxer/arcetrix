export interface InvoicePaymentData {
  orderNumber: string;
  totalAmount: number;
  amountPaid?: number;
  balanceDue?: number;
  currency: string;
  paymentStatus: string;
  payments?: { reference?: string; method?: string; channel?: string; paidAt?: string; amount: number }[];
  pay: { authorizationUrl: string | null } | null;
  payState: 'unpaid' | 'ready' | 'stale' | 'paid' | 'closed';
}

const label = (value?: string) => value?.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
const provider = (value?: string) => value === 'korapay' ? 'KoraPay' : label(value);

export default function InvoicePaymentDetails({ invoice }: { invoice: InvoicePaymentData }) {
  const money = new Intl.NumberFormat('en-NG', { style: 'currency', currency: invoice.currency || 'NGN' });
  const paid = invoice.paymentStatus === 'paid';
  const received = invoice.amountPaid ?? (paid ? invoice.totalAmount : 0);
  const balance = invoice.balanceDue ?? Math.max(0, invoice.totalAmount - received);
  const closed = invoice.payState === 'closed';
  const status = paid ? 'Paid' : closed ? 'Payment closed' : received > 0 ? 'Partially paid' : 'Awaiting payment';
  const checkout = !closed && invoice.payState === 'ready' ? invoice.pay?.authorizationUrl : null;
  const supportUrl = `mailto:support@drinksharbour.com?subject=${encodeURIComponent(`Invoice ${invoice.orderNumber}`)}`;

  return (
    <section aria-labelledby="invoice-payment-heading" className="mb-6 space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="invoice-payment-heading" className="font-semibold text-gray-900">Payment details</h2>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paid ? 'bg-green-100 text-green-800' : 'bg-white text-gray-700'}`}>
          {status}
        </span>
      </header>
      <dl className="space-y-1.5">
        <div className="flex justify-between gap-3"><dt className="text-gray-600">Received</dt><dd className="font-medium tabular-nums">{money.format(received)}</dd></div>
        {!closed && (
          <div className="flex justify-between gap-3 border-t border-gray-200 pt-2">
            <dt className="font-semibold text-gray-900">Balance due</dt>
            <dd className="font-bold tabular-nums text-gray-900">{money.format(balance)}</dd>
          </div>
        )}
      </dl>
      {!!invoice.payments?.length && (
        <ul aria-label="Payments received" className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white px-3">
          {invoice.payments.map((payment, index) => (
            <li key={payment.reference || index} className="flex justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{[provider(payment.method), label(payment.channel)].filter(Boolean).join(' · ') || 'Payment received'}</p>
                {payment.reference && <p className="break-all text-xs text-gray-600">{payment.reference}</p>}
                {payment.paidAt && <p className="text-xs text-gray-600">{new Date(payment.paidAt).toLocaleDateString('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' })}</p>}
              </div>
              <span className="shrink-0 font-medium tabular-nums">{money.format(payment.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      {paid ? <p className="text-green-800">Payment complete. Thank you.</p> : checkout && balance > 0 ? (
        <a href={checkout} className="block rounded-lg bg-red-800 px-4 py-3 text-center font-semibold text-white hover:bg-red-900">
          Pay {money.format(balance)}
        </a>
      ) : (
        <p className="text-gray-600">
          {closed ? 'Questions about this payment? ' : invoice.payState === 'stale' ? 'A new payment link is needed for this balance. ' : 'A payment link is currently unavailable. '}
          <a href={supportUrl} className="font-medium text-red-800 underline">Contact DrinksHarbour</a>
        </p>
      )}
    </section>
  );
}
