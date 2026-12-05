'use client';

/**
 * Concrete after-sales promise for checkout, replacing the old generic
 * "Easy Returns" badge.
 *
 * Every claim here comes from the published policy pages so the checkout
 * never promises more than those pages do (/returns for the return terms,
 * /authenticity-guarantee for product authenticity). Copy is kept short —
 * the pages carry the detail — but states what the customer gets and how to
 * raise an issue, per the checkout trust audit.
 */

import React from 'react';
import Link from 'next/link';
import * as Icon from 'react-icons/pi';

const CheckoutTrustPolicy: React.FC = () => (
  <div className="rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-3 text-xs text-gray-600 leading-relaxed">
    <p className="font-semibold text-gray-800 flex items-center gap-1.5">
      <Icon.PiShieldCheckBold size={13} className="text-green-600 flex-shrink-0" />
      Every bottle is sourced from verified vendors and{' '}
      <Link href="/authenticity-guarantee" className="text-red-700 underline underline-offset-2 hover:text-red-800">
        guaranteed authentic
      </Link>.
    </p>
    <p className="mt-1.5 flex items-start gap-1.5">
      <Icon.PiArrowCounterClockwiseBold size={13} className="text-amber-500 flex-shrink-0 mt-0.5" />
      <span>
        Damaged, incorrect or tampered product? You get a replacement or a full refund.
        Report it within <strong className="font-semibold">7 days of delivery</strong> (transit
        damage: within 24&nbsp;h) via the{' '}
        <Link href="/contact?subject=returns" className="text-red-700 underline underline-offset-2 hover:text-red-800">
          contact form
        </Link>{' '}
        or WhatsApp — we arrange a free pickup and refund within 3–5 business days of approval.{' '}
        <Link href="/returns" className="text-red-700 underline underline-offset-2 hover:text-red-800">
          Full returns policy
        </Link>
      </span>
    </p>
  </div>
);

export default CheckoutTrustPolicy;
