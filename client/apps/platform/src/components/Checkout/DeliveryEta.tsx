'use client';

/**
 * Expected-arrival line for checkout.
 *
 * Shown directly above the pay button once the delivery option is resolved,
 * so the customer sees when the order should arrive before committing to
 * pay. Dates are counted in business days from today using the delivery
 * window the shipping quote returned (deliveryDaysMin/Max from
 * /api/shipping/calculate); when the quote carries no day estimate, the
 * caller's fallback copy for the destination is shown instead.
 */

import React from 'react';

const DAY_FMT = new Intl.DateTimeFormat('en-NG', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

function addBusinessDays(from: Date, days: number): Date {
  const date = new Date(from);
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return date;
}

interface Props {
  daysMin?: number;
  daysMax?: number;
  /** Copy shown when the quote has no usable day estimate. */
  fallback?: string;
}

export function formatDeliveryDateRange(daysMin?: number, daysMax?: number, quotedAt = Date.now()): string | null {
  if (daysMin == null || daysMax == null || !Number.isInteger(daysMin) || !Number.isInteger(daysMax) || daysMin < 0 || daysMax < daysMin) return null;
  // Lagos is UTC+1 year-round. Use its calendar date even on browsers elsewhere.
  const today = new Date(quotedAt + 60 * 60 * 1000);
  const from = DAY_FMT.format(addBusinessDays(today, daysMin));
  return daysMin === daysMax ? from : `${from} – ${DAY_FMT.format(addBusinessDays(today, daysMax))}`;
}

const DeliveryEta: React.FC<Props> = ({ daysMin, daysMax, fallback }) => {
  const range = formatDeliveryDateRange(daysMin, daysMax);
  if (!range) return fallback ? <span>{fallback}</span> : null;
  if (daysMin === 0 && daysMax === 0) {
    return <span><strong className="font-semibold text-gray-800">Same-day delivery</strong> · {range}</span>;
  }
  return (
    <span>
      Estimated delivery <strong className="font-semibold text-gray-800">{range}</strong> — timing may vary with your exact address.
    </span>
  );
};

export default DeliveryEta;

export { addBusinessDays };
