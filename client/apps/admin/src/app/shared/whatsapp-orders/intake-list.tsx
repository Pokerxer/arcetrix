'use client';

import Link from 'next/link';
import { PiArrowUpRight, PiReceipt, PiSpinnerGap } from 'react-icons/pi';
import { routes } from '@/config/routes';
import { IntakeDate, IntakeFeedback, IntakePagination, IntakeSection, intakeAmount, secondaryAction } from './intake-ui';
import styles from './intake.module.css';

export interface Row {
  _id: string;
  orderNumber: string;
  totalAmount: number;
  paymentStatus: string;
  status: string;
  createdAt: string;
  customerType?: 'retail' | 'business';
  placedBy?: { firstName?: string; lastName?: string } | string | null;
  shippingAddress?: { fullName?: string; phone?: string } | null;
  user?: { firstName?: string; lastName?: string } | null;
}

const paymentStyles: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-800',
  pending: 'bg-amber-50 text-amber-900',
  failed: 'bg-red-50 text-red-800',
  refunded: 'bg-sky-50 text-sky-800',
  partially_refunded: 'bg-sky-50 text-sky-800',
};

function fullName(person: Row['placedBy'] | Row['user']) {
  return person && typeof person === 'object' ? [person.firstName, person.lastName].filter(Boolean).join(' ') : '';
}

function PaymentStatus({ value }: { value: string }) {
  const label = value ? value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ') : 'Unavailable';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${paymentStyles[value] ?? 'bg-gray-100 text-gray-700'}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

export default function IntakeList({ rows, loading, error, page, pageCount, total, onPageChange, onRetry }: {
  rows: Row[];
  loading: boolean;
  error?: string;
  page: number;
  pageCount?: number;
  total?: number;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}) {
  const showOperator = rows.some(order => fullName(order.placedBy));
  return (
    <IntakeSection id="order-history" title="Order history" icon={<PiReceipt size={21} />}
      detail={typeof total === 'number' ? `${total} ${total === 1 ? 'order' : 'orders'}` : undefined}>
      {error ? (
        <IntakeFeedback state="error" icon={null} title="Could not load orders" detail={error === 'Could not load orders' ? undefined : error}
          action={<button type="button" className={secondaryAction} onClick={onRetry}>Retry orders</button>} />
      ) : loading ? (
        <IntakeFeedback state="loading" icon={<PiSpinnerGap size={22} className="motion-safe:animate-spin" />} title="Loading orders…" />
      ) : !rows.length ? (
        <IntakeFeedback icon={<PiReceipt size={22} />} title="No WhatsApp orders yet"
          action={<Link href={routes.whatsappOrders.create} className={secondaryAction}>Create an order</Link>} />
      ) : (
        <table className={styles.table} role="table" aria-labelledby="order-history-title">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Order</th>
              <th scope="col" role="columnheader">Customer</th>
              <th scope="col" role="columnheader" data-align="right">Total</th>
              <th scope="col" role="columnheader">Payment</th>
              <th scope="col" role="columnheader">Created</th>
              {showOperator && <th scope="col" role="columnheader">Placed by</th>}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.map(order => (
              <tr key={order._id} role="row">
                <th scope="row" role="rowheader">
                  <span aria-hidden="true" className={styles.mobileLabel}>Order</span>
                  <Link href={routes.eCommerce.orderDetails(order._id)}
                    className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded font-semibold text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17664c]">
                    <span>{order.orderNumber}</span><PiArrowUpRight size={13} className="shrink-0" aria-hidden="true" />
                  </Link>
                </th>
                <td role="cell">
                  <span aria-hidden="true" className={styles.mobileLabel}>Customer</span>
                  <div className="font-semibold text-gray-900">{order.shippingAddress?.fullName || fullName(order.user) || 'Guest'}</div>
                  {order.shippingAddress?.phone && <div className="mt-0.5 text-xs text-gray-600">{order.shippingAddress.phone}</div>}
                  {order.customerType === 'business' && <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-[#b20202]">Business</span>}
                </td>
                <td role="cell" data-align="right">
                  <span aria-hidden="true" className={styles.mobileLabel}>Total</span>
                  <span className="font-semibold tabular-nums text-gray-900">{intakeAmount(order.totalAmount)}</span>
                </td>
                <td role="cell">
                  <span aria-hidden="true" className={styles.mobileLabel}>Payment</span>
                  <PaymentStatus value={order.paymentStatus} />
                </td>
                <td role="cell" className="text-gray-600">
                  <span aria-hidden="true" className={styles.mobileLabel}>Created</span>
                  <IntakeDate value={order.createdAt} />
                </td>
                {showOperator && (
                  <td role="cell" className="text-gray-600">
                    <span aria-hidden="true" className={styles.mobileLabel}>Placed by</span>
                    {fullName(order.placedBy) || '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(page > 1 || (pageCount ?? 0) > 1) && (
        <IntakePagination label="Order pages" page={page} pageCount={pageCount} hasNext={page < (pageCount ?? 0)}
          loading={loading} onPageChange={onPageChange} />
      )}
    </IntakeSection>
  );
}
