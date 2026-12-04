import { businessDate, businessLabel, nameCase, naira } from './business-types';
import type { BusinessInvoice, BusinessQuote } from './business-quote-types';
import styles from './business-print.module.css';

type QuoteLine = BusinessQuote['lines'][number];

function ProductLine({ line }: { line: QuoteLine }) {
  return <>
    <span className="block break-words font-semibold">{nameCase(line.productName)}</span>
    <span className="block break-words font-normal text-zinc-600">{[line.brand, line.sizeName, line.packaging].filter(Boolean).map(nameCase).join(' · ')}</span>
    {!line.substitution && line.requestedName && <span className="block break-words text-xs font-normal text-zinc-600">Requested as {nameCase(line.requestedName)}</span>}
    {line.substitution && <div className="mt-1 break-words text-xs font-normal text-amber-900">
      Alternative: {nameCase(line.substitution.productName)} {line.substitution.sizeName}
      {line.substitution.reason && <p className="mt-1">{line.substitution.reason}</p>}
    </div>}
  </>;
}

export default function QuoteDocument({ quote, invoice }: { quote: BusinessQuote; invoice?: BusinessInvoice }) {
  return <div className={styles.printDocument}>
    <div className="mb-4 grid min-w-0 gap-4 border-b border-zinc-200 pb-4 sm:grid-cols-2">
      <div><p className="text-sm font-semibold text-[#b20202]">DrinksHarbour Business</p><h3 className="mt-1 text-2xl font-semibold tracking-tight">{invoice ? 'Invoice' : `Quotation V${quote.version}`}</h3></div>
      <div className="min-w-0 break-words text-sm text-zinc-700 sm:text-right">
        <p className="font-semibold">{quote.customer.registeredName}</p>
        <p>{quote.customer.fullName}</p>
        <p>{[quote.customer.addressLine1, quote.customer.city, quote.customer.state].filter(Boolean).join(', ')}</p>
      </div>
    </div>
    <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="font-semibold">{invoice ? 'Invoice number' : 'Quotation reference'}</dt><dd className="break-all">{invoice?.invoiceNumber || quote.reference || quote._id}</dd></div>
      <div><dt className="font-semibold">{invoice ? 'Paid' : 'Valid until'}</dt><dd>{businessDate(invoice?.paidAt || quote.validUntil)}</dd></div>
      {quote.estimatedDeliveryDate && <div><dt className="font-semibold">Estimated delivery</dt><dd>{businessDate(quote.estimatedDeliveryDate)}</dd></div>}
      {quote.order && <div><dt className="font-semibold">Order number</dt><dd className="break-all">{quote.order.orderNumber}</dd></div>}
    </dl>
    <ul className={`${styles.mobileLines} divide-y divide-zinc-200 rounded-xl border border-zinc-200 md:hidden`} aria-label="Quoted products">
      {quote.lines.map(line => <li key={line.requestItem} className="px-3 py-3 text-sm">
        <ProductLine line={line} />
        <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-2 text-xs">
          {[
            ['Quantity', [line.quantity, line.unit].filter(Boolean).join(' ')],
            ['Unit price', naira.format(line.unitPrice)],
            ['Discount', naira.format(line.discountAmount)],
            ['Tax', naira.format(line.taxAmount)],
          ].map(([label, value]) => <div key={label} className="min-w-0">
            <dt className="text-zinc-600">{label}</dt>
            <dd className="break-words font-semibold tabular-nums">{value}</dd>
          </div>)}
        </dl>
      </li>)}
    </ul>
    <div className={`${styles.desktopLines} hidden rounded-xl border border-zinc-200 md:block`}>
      <table className="w-full table-fixed text-left text-sm" aria-label="Quoted products">
        <thead className="bg-zinc-50"><tr>{['Product', 'Quantity', 'Unit price', 'Discount', 'Tax'].map((name, index) => <th key={name} className={`px-2 py-2 ${index === 0 ? 'w-[38%]' : 'text-right'}`} scope="col">{name}</th>)}</tr></thead>
        <tbody className="divide-y divide-zinc-200">{quote.lines.map(line => <tr key={line.requestItem} className="align-top">
          <th scope="row" className="px-2 py-2"><ProductLine line={line} /></th>
          <td className="break-words px-2 py-2 text-right">{line.quantity} {line.unit}</td>
          <td className="break-words px-2 py-2 text-right tabular-nums">{naira.format(line.unitPrice)}</td>
          <td className="break-words px-2 py-2 text-right tabular-nums">{naira.format(line.discountAmount)}</td>
          <td className="break-words px-2 py-2 text-right tabular-nums">{naira.format(line.taxAmount)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <dl className="ml-auto mt-4 w-full max-w-sm space-y-2 rounded-xl bg-zinc-50 p-3 text-sm sm:p-4">
      {([
        ['Subtotal', quote.subtotal], ['Discount', -quote.discountTotal], ['Tax', quote.taxAmount],
        ['Delivery', quote.shippingFee], ['Packaging', quote.packagingFee], ['Total', quote.total],
        ['Verified payments', quote.amountPaid], ['Balance', quote.balance],
      ] as const).map(([name, amount]) => <div key={name} className={`flex justify-between gap-3 ${name === 'Total' || name === 'Balance' ? 'border-t border-zinc-200 pt-2 font-bold' : ''}`}><dt>{name}</dt><dd className="min-w-0 break-words text-right tabular-nums">{naira.format(amount)}</dd></div>)}
    </dl>
    {quote.paymentTerms && <p className="mt-4 whitespace-pre-wrap break-words text-sm"><strong>Payment terms</strong> {quote.paymentTerms}</p>}
    {quote.terms && <p className="mt-2 whitespace-pre-wrap break-words text-sm"><strong>Terms</strong> {quote.terms}</p>}
    {quote.receipts.length > 0 && <div className="mt-4 text-sm">
      <h3 className="font-semibold">Payment receipts</h3>
      <ul className="mt-2 space-y-2">{quote.receipts.map(receipt => <li key={receipt.reference} className="break-all">{naira.format(receipt.amount)} · {businessDate(receipt.paidAt)} · {receipt.reference}</li>)}</ul>
    </div>}
    {invoice && <p className="mt-4 text-sm font-semibold">{businessLabel(quote.status)}</p>}
  </div>;
}
