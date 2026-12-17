'use client';
import React from 'react';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency-ngn';
const fmtNgn = (n: number) =>
  new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode(), minimumFractionDigits: 0 }).format(n);

export default function BuilderTotalsCard({ subtotal, shippingFee, total, editingQuotation }: {
  subtotal: number; shippingFee: number | null; total: number; editingQuotation?: boolean;
}) {
  return (
    <div className="space-y-1.5 border-t border-gray-100 px-4 py-3 text-sm">
      <div className="flex justify-between text-gray-600"><span>Subtotal</span><span className="font-semibold">{fmtNgn(subtotal)}</span></div>
      <div className="flex justify-between text-gray-600"><span>Delivery</span><span className="font-semibold">{shippingFee === null ? 'To be confirmed' : fmtNgn(shippingFee)}</span></div>
      <div className="flex justify-between border-t border-gray-100 pt-2 font-bold text-gray-900"><span>{shippingFee === null ? 'Total excluding delivery' : 'Total'}</span><span>{fmtNgn(total)}</span></div>
      {!editingQuotation && <p className="pt-1 text-xs text-gray-400">Prices are final marketplace prices — the server re-prices at submit. No coupons on WhatsApp orders.</p>}
    </div>
  );
}
