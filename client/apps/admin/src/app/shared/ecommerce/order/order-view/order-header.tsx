'use client';

import Link from 'next/link';
import { PiArrowLeftBold, PiPrinterBold, PiStorefrontBold } from 'react-icons/pi';
import { routes } from '@/config/routes';
import type { Order } from '@/services/order.service';
import { previewWhatsappOrderDocument } from '@/utils/print/whatsapp-order-print';
import { formatCurrency, parseDate } from './format';
import { PaymentBadge } from './widgets';

const orderDate = new Intl.DateTimeFormat('en-NG', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Africa/Lagos',
});

export default function OrderHeader({ order }: { order: Order }) {
  const placedAt = parseDate(order.placedAt) ?? parseDate(order.createdAt);
  const isWhatsAppOrder = order.originChannel === 'whatsapp';
  const isPOS = order.source === 'pos' || Boolean(order.receiptNumber);

  return (
    <header className="border-b border-muted pb-4 pt-5 sm:pt-6">
      <Link
        href={routes.eCommerce.orders}
        className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 focus-visible:underline print:hidden"
      >
        <PiArrowLeftBold className="h-3.5 w-3.5" aria-hidden /> Orders
      </Link>

      <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="break-words text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
              Order #{order.orderNumber}
            </h1>
            <PaymentBadge status={order.paymentStatus} />
          </div>

          <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 [&>li+li]:before:me-3 [&>li+li]:before:text-gray-400 [&>li+li]:before:content-['·']">
            <li>
              {placedAt ? (
                <time dateTime={placedAt.toISOString()}>{orderDate.format(placedAt)}</time>
              ) : 'Date unknown'}
            </li>
            <li>{order.items.length} {order.items.length === 1 ? 'item' : 'items'}</li>
            <li>Total <strong className="font-semibold text-gray-900">{formatCurrency(order.totalAmount, order.currency)}</strong></li>
            {isPOS && (
              <li>
                <span className="inline-flex items-center gap-1.5">
                  <PiStorefrontBold className="h-4 w-4" aria-hidden />
                  {order.receiptNumber ? `POS · ${order.receiptNumber}` : 'POS'}
                </span>
              </li>
            )}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => isWhatsAppOrder ? previewWhatsappOrderDocument(order, 'invoice') : window.print()}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-muted px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 print:hidden"
        >
          <PiPrinterBold className="h-4 w-4" aria-hidden /> {isWhatsAppOrder ? 'Print invoice' : 'Print'}
        </button>
      </div>
    </header>
  );
}
