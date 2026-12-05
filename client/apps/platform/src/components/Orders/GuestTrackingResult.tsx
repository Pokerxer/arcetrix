'use client';

import Link from 'next/link';
import * as Icon from 'react-icons/pi';
import OrderProgress from './OrderProgress';
import { fmt, fmtDate, getCfg } from './tracking-display';

// The strict projection returned by POST /api/orders/track — exactly what the
// server allows a guest to see: no address, no contact, no totals beyond what
// the guest already knows they paid.
export interface GuestOrderItem {
  name: string;
  size?: string;
  quantity: number;
  priceAtPurchase: number;
  itemSubtotal: number;
}

export interface GuestOrder {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  currency?: string;
  placedAt: string;
  delivery: { method?: string; etaDaysMin?: number; etaDaysMax?: number; zoneLabel?: string };
  destination: { city?: string; state?: string };
  items: GuestOrderItem[];
  note?: string;
}

const PAYMENT_LABELS: Record<string, string> = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  failed: 'Payment failed',
  refunded: 'Refunded',
  partially_refunded: 'Partially refunded',
};

function etaText(delivery: GuestOrder['delivery']) {
  if (delivery.etaDaysMin != null && delivery.etaDaysMax != null) {
    return `${delivery.etaDaysMin}–${delivery.etaDaysMax} days`;
  }
  return null;
}

export default function GuestTrackingResult({ order, onReset }: { order: GuestOrder; onReset: () => void }) {
  const statusLo = order.status?.toLowerCase() || 'pending';
  const cfg = getCfg(order.status);
  const StatusIc = cfg.icon;
  const isCancelled = statusLo === 'cancelled' || statusLo === 'refunded';
  const eta = etaText(order.delivery);
  const signInHref = `/login?redirect=${encodeURIComponent(`/order-tracking?ref=${encodeURIComponent(order.orderNumber)}`)}`;

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Sticky header */}
      <div className="bg-white border-b border-stone-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3 sm:flex-nowrap">
          <button type="button" aria-label="Back to the tracking form" onClick={onReset}
            className="min-h-11 min-w-11 p-2 rounded-xl hover:bg-stone-100 text-stone-500 transition-colors">
            <Icon.PiArrowLeftBold size={17} />
          </button>
          <div className="flex-1 min-w-0 basis-[calc(100%-4rem)] sm:basis-auto">
            <p className="break-all text-sm font-black text-stone-900">Order #{order.orderNumber}</p>
            <p className="text-xs text-stone-400 hidden sm:block">{fmtDate(order.placedAt)}</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${cfg.bg} ${cfg.border} ${cfg.color}`}>
            <StatusIc size={11} />
            {statusLo.charAt(0).toUpperCase() + statusLo.slice(1).replaceAll('_', ' ')}
          </span>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-7 space-y-5">
        {/* Fulfilment note */}
        {order.note && (
          <div className={`flex items-start gap-3.5 border rounded-2xl p-5 ${
            isCancelled ? 'bg-red-50 border-red-200' : 'bg-white border-stone-200'}`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isCancelled ? 'bg-red-100' : 'bg-stone-100'}`}>
              {isCancelled
                ? <Icon.PiXCircleBold size={20} className="text-red-600" />
                : <Icon.PiTruckBold size={20} className="text-stone-500" />}
            </div>
            <p className={`text-sm leading-relaxed ${isCancelled ? 'text-red-700 font-medium' : 'text-stone-600'}`}>{order.note}</p>
          </div>
        )}

        {/* Progress timeline */}
        {!isCancelled && statusLo !== 'partially_shipped' && <OrderProgress status={order.status} />}
        {statusLo === 'partially_shipped' && (
          <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
            Some items have shipped; the rest are still being prepared.
          </p>
        )}

        {/* Delivery + items */}
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex items-center gap-2">
              <Icon.PiShoppingBagBold size={15} className="text-red-700" />
              <h3 className="font-black text-stone-900 text-sm">Items ({order.items.length})</h3>
            </div>
            <ul className="divide-y divide-stone-50">
              {order.items.map((item, i) => (
                <li key={i} className="flex items-center gap-4 p-4">
                  <div className="w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center flex-shrink-0">
                    <Icon.PiPackageBold size={16} className="text-stone-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-stone-900 line-clamp-1">{item.name}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-xs text-stone-400">{fmt(item.priceAtPurchase)} × {item.quantity}</span>
                      {item.size && <span className="text-[10px] bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded font-medium">{item.size}</span>}
                    </div>
                  </div>
                  <p className="font-bold text-sm text-stone-900 flex-shrink-0">{fmt(item.itemSubtotal)}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
            <h3 className="font-black text-stone-900 text-sm flex items-center gap-2">
              <Icon.PiMapPinBold size={14} className="text-red-700" /> Delivery
            </h3>
            <div className="text-xs text-stone-600 space-y-1.5 leading-relaxed">
              {order.destination.city || order.destination.state ? (
                <p className="flex items-center gap-1.5">
                  <Icon.PiMapPinBold size={11} className="text-stone-400" />
                  {[order.destination.city, order.destination.state].filter(Boolean).join(', ')}
                </p>
              ) : null}
              {eta && (
                <p className="flex items-center gap-1.5">
                  <Icon.PiClockBold size={11} className="text-stone-400" /> Estimated arrival {eta}
                  {order.delivery.zoneLabel ? <span className="text-stone-400"> · {order.delivery.zoneLabel}</span> : null}
                </p>
              )}
              {order.delivery.method && (
                <p className="flex items-center gap-1.5">
                  <Icon.PiTruckBold size={11} className="text-stone-400" /> {order.delivery.method === 'standard' ? 'Standard delivery' : order.delivery.method}
                </p>
              )}
              <p className="flex items-center gap-1.5">
                <Icon.PiWalletBold size={11} className="text-stone-400" />
                {PAYMENT_LABELS[order.paymentStatus] || order.paymentStatus}
              </p>
            </div>
          </div>
        </div>

        {/* Guest cross-sell + actions */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center flex-shrink-0">
              <Icon.PiUserCircleBold size={18} className="text-red-700" />
            </div>
            <div>
              <p className="font-bold text-sm text-stone-900">Full tracking requires sign in</p>
              <p className="text-xs text-stone-500 mt-0.5">
                Sign in to see the full order detail, shipment groups and returns for this order.
              </p>
            </div>
          </div>
          <Link href={signInHref}
            className="inline-flex min-h-11 items-center justify-center gap-2 bg-gradient-to-br from-red-700 to-red-900 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:from-red-800 hover:to-red-950 transition-all shadow-md shadow-red-900/20 flex-shrink-0">
            <Icon.PiSignInBold size={14} /> Sign in for full order tracking
          </Link>
        </div>

        <div className="flex flex-wrap gap-3 justify-between items-center pt-1 pb-6">
          <button type="button" onClick={onReset}
            className="inline-flex items-center gap-2 border border-stone-200 text-stone-600 px-5 py-2.5 rounded-xl font-bold text-sm hover:border-red-200 hover:text-red-700 transition-all">
            <Icon.PiMagnifyingGlassBold size={14} /> Track another order
          </button>
          <Link href="/contact?subject=order"
            className="inline-flex items-center gap-2 border border-stone-200 text-stone-600 px-5 py-2.5 rounded-xl font-bold text-sm hover:border-red-200 hover:text-red-700 transition-all">
            <Icon.PiHeadsetBold size={14} /> Get Help
          </Link>
        </div>
      </div>
    </div>
  );
}
