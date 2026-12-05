'use client';

/**
 * Shows the conditions for the first-order delivery discount.
 *
 * Two presentations of one verdict: a slim dismissible strip for the header, and
 * a card for the cart page. Both read the shared probe; the offer stays hidden
 * for anyone who cannot claim it. Pending, dismissed and ineligible states do
 * not render a replacement strip or reserve header space.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import * as Icon from 'react-icons/pi';
import { useFirstOrderPerk } from '@/context/FirstOrderPerkContext';
import { describeFirstOrderPerkOffer } from '@/lib/promoCopy';

const DISMISS_KEY = 'dh_first_order_perk_dismissed';

interface Props {
  /** `bar` for the site-wide header strip, `card` for the cart page. */
  variant?: 'bar' | 'card';
  /** Cart subtotal, so a shopper below the minimum sees the exact shortfall. */
  subtotal?: number;
  /** Where to return after signing in. */
  returnTo?: string;
}

const FirstOrderPerkBanner: React.FC<Props> = ({
  variant = 'card',
  subtotal,
  returnTo = '/checkout',
}) => {
  const { perk, loading } = useFirstOrderPerk();
  const [dismissed, setDismissed] = useState(true); // assume dismissed until localStorage says otherwise
  const [mounted, setMounted] = useState(false);

  // Read the dismissal after mount so the server-rendered markup and the first
  // client render agree; reading localStorage during render would mismatch.
  useEffect(() => {
    setMounted(true);
    if (variant !== 'bar') { setDismissed(false); return; }
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, [variant]);

  const promo = describeFirstOrderPerkOffer(perk, { subtotal, returnTo });

  if (!mounted || loading || !promo || dismissed) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* private mode — forget it */ }
  };

  // ── Header strip ──────────────────────────────────────────────────────────
  if (variant === 'bar') {
    return (
      <div className="w-full bg-black text-white" role="status">
        <div className="container mx-auto flex min-h-10 items-center justify-center gap-2 px-4 text-center sm:gap-3">
          <Icon.PiTruckBold size={16} className="flex-shrink-0" aria-hidden="true" />
          <p className="min-w-0 py-1.5 text-xs leading-snug sm:text-sm">
            <span className="font-bold">{promo.headline}</span>{' '}
            <span className="block sm:inline">{promo.detail}</span>
          </p>
          {promo.cta && (
            <Link
              href={promo.cta.href}
              className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap text-xs font-bold underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-white sm:text-sm"
            >
              {promo.cta.label}
            </Link>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss offer"
            className="flex min-h-10 min-w-8 shrink-0 items-center justify-center opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-white"
          >
            <Icon.PiXBold size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  // ── Cart / checkout card ──────────────────────────────────────────────────
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3 sm:p-4"
    >
      <Icon.PiTruckBold
        size={20}
        className="mt-0.5 flex-shrink-0 text-blue-600"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-blue-900">
          {promo.headline}
        </p>
        <p className="mt-0.5 text-xs text-blue-700 sm:text-sm">
          {promo.detail}
        </p>
      </div>
      {promo.cta && (
        <Link
          href={promo.cta.href}
          className="flex-shrink-0 self-center rounded-lg bg-black px-3 py-2 text-xs font-bold text-white hover:bg-gray-800 transition-colors"
        >
          {promo.cta.label}
        </Link>
      )}
    </div>
  );
};

export default FirstOrderPerkBanner;
