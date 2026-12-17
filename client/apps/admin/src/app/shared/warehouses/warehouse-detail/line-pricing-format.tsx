'use client';

// Shared formatting for the warehouse pricing section and cost history.
import Link from 'next/link';
import type { CostHistoryEntry } from '@/services/warehouseLinePricing.service';
import { routes } from '@/config/routes';
import { transferNumberOf } from './line-pricing-utils';
import { getCurrencyCode, symbolFor } from '@/lib/currency';

const SYMBOL: Record<string, string> = new Proxy(
  {},
  // Any code → its symbol; base-currency codes (incl. legacy NGN) → the tenant's.
  { get: (_t, key) => (typeof key === 'string' ? symbolFor(key) : undefined) }
);

export const fmtMoney = (v: number, currency = getCurrencyCode()): string =>
  `${SYMBOL[currency] ?? `${currency} `}${v.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

/** The purchase order or transfer a cost came from, linked when we can. */
export function CostSourceRef({ entry }: { entry: CostHistoryEntry }) {
  const linkCls = 'font-semibold text-[#b20202] hover:underline';
  if (entry.source === 'purchase' && entry.purchaseOrderId) {
    return (
      <Link
        href={routes.eCommerce.purchaseDetails(entry.purchaseOrderId)}
        className={linkCls}
      >
        {entry.reference || 'Purchase order'}
      </Link>
    );
  }
  const transfer =
    entry.source === 'transfer' ? transferNumberOf(entry.reference) : null;
  if (transfer) {
    return (
      <Link
        href={`${routes.eCommerce.stockTransfers}?q=${encodeURIComponent(transfer)}`}
        className={linkCls}
      >
        {transfer}
      </Link>
    );
  }
  return <span>{entry.reference}</span>;
}
