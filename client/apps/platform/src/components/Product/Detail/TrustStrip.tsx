'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  PiStorefront,
  PiSealCheck,
  PiArrowCounterClockwise,
  PiTruck,
  PiCreditCard,
  PiWhatsappLogo,
  PiCheckCircleFill,
} from 'react-icons/pi';
import { ABUJA_DELIVERY_ELIGIBILITY } from '@/lib/deliveryCopy';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
const WHATSAPP_PHONE = process.env.NEXT_PUBLIC_WHATSAPP_PHONE || '2347048004020';

interface TrustStripProps {
  /** Central Product id — feeds the public verified-purchase review count. */
  productId: string;
  /** Name of the seller behind the currently selected offer (SellerChoices). */
  sellerName?: string;
  /** Glue provided by Detail/index: opens the reviews tab and scrolls to it. */
  onViewReviews?: () => void;
}

interface ReviewsCountResponse {
  success?: boolean;
  data?: {
    pagination?: { total?: number };
    verifiedPurchaseSummary?: { averageRating?: number };
  };
}

interface OpayAvailabilityResponse {
  enabled?: boolean;
}

/**
 * Compact purchase-decision trust strip (audit item 11). Every claim links to
 * the real policy page or is computed from live data — no invented promises:
 * - Seller identification comes from the selected offer (no link).
 * - Authenticity → /authenticity-guarantee (full guarantee terms).
 * - Damage/wrong-item resolution → /returns (free pickup, replacement or refund).
 * - Delivery commitment → /shipping-info (published delivery terms).
 * - Payment → /faqs#payments lists the processors actually wired to checkout
 *   (Korapay for card/bank transfer, Stripe for international cards, OPay only
 *   when its live availability probe answers "enabled" — same probe as checkout).
 * - Verified-purchase count comes from the public GET /api/products/:id/reviews
 *   endpoint filtered to verified=true (Review.isVerifiedPurchase); hidden when
 *   there are none — the count is never invented.
 * - Support → the same WhatsApp number the FAQ and returns pages publish.
 */
export default function TrustStrip({ productId, sellerName, onViewReviews }: TrustStripProps) {
  const [verifiedReviews, setVerifiedReviews] = useState<{ count: number; rating?: number } | null>(null);
  const [opayEnabled, setOpayEnabled] = useState(false);

  // Verified-purchase review count — public endpoint, same one ProductReviews
  // uses; filtered server-side to isVerifiedPurchase.
  useEffect(() => {
    if (!productId) return;
    const controller = new AbortController();
    setVerifiedReviews(null);
    fetch(`${API_URL}/api/products/${productId}/reviews?verified=true&limit=1`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ReviewsCountResponse>) : null))
      .then((data) => {
        const total = data?.data?.pagination?.total;
        if (controller.signal.aborted || typeof total !== 'number' || !Number.isFinite(total) || total <= 0) return;
        setVerifiedReviews({ count: total, rating: data?.data?.verifiedPurchaseSummary?.averageRating });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [productId]);

  // OPay renders only when its gateway answers "enabled" — checkout filters the
  // method the same way, so the badge can never promise an unavailable provider.
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/payments/opay/availability', { signal: controller.signal })
      .then(async (response) => response.ok && ((await response.json()) as OpayAvailabilityResponse).enabled === true)
      .then((enabled) => setOpayEnabled(enabled))
      .catch(() => setOpayEnabled(false));
    return () => controller.abort();
  }, []);

  const pillLink = 'inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b20202]';
  const pillText = 'inline-flex items-center gap-1.5 rounded-full border border-zinc-100 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-600';

  return (
    <section aria-label="Why you can buy with confidence" className="rounded-2xl border border-zinc-200 px-4 py-3">
      <ul className="flex flex-wrap gap-2">
        {sellerName && (
          <li className={pillText}>
            <PiStorefront size={13} aria-hidden className="shrink-0 text-zinc-500" />
            <span>
              Sold by <span className="font-semibold text-zinc-900">{sellerName}</span> · approved seller
            </span>
          </li>
        )}
        <li>
          <Link
            href="/authenticity-guarantee"
            className={pillLink}
            title="How every bottle reaches you — the full guarantee terms"
          >
            <PiSealCheck size={13} aria-hidden className="shrink-0 text-emerald-600" />
            100% authentic — full guarantee terms
          </Link>
        </li>
        <li>
          <Link
            href="/returns"
            className={pillLink}
            title="Damaged, wrong or defective item: report within 24 h for free pickup and a replacement or full refund"
          >
            <PiArrowCounterClockwise size={13} aria-hidden className="shrink-0 text-zinc-500" />
            Damaged, wrong or defective? Free pickup, replacement or refund
          </Link>
        </li>
        <li>
          <Link href="/shipping-info" className={pillLink} title={ABUJA_DELIVERY_ELIGIBILITY}>
            <PiTruck size={13} aria-hidden className="shrink-0 text-zinc-500" />
            Nationwide delivery · Abuja same-day options
          </Link>
        </li>
        <li>
          <Link
            href="/faqs#payments"
            className={pillLink}
            title="Card & bank transfer via Korapay · International cards via Stripe · DH Wallet & gift cards"
          >
            <PiCreditCard size={13} aria-hidden className="shrink-0 text-zinc-500" />
            <span>
              Secure payment — Korapay · Stripe{opayEnabled && <> · OPay</>}
            </span>
          </Link>
        </li>
        <li>
          <a
            href={`https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent('Hi DrinksHarbour! I have a question about ')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-[#25D366] hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b20202]"
          >
            <PiWhatsappLogo size={13} aria-hidden className="shrink-0 text-[#25D366]" />
            Support on WhatsApp 24/7
          </a>
        </li>
      </ul>

      {onViewReviews && verifiedReviews && (
        <button
          type="button"
          onClick={onViewReviews}
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 underline-offset-4 hover:text-[#b20202] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b20202] focus-visible:ring-offset-2"
        >
          <PiCheckCircleFill size={14} aria-hidden className="shrink-0 text-emerald-600" />
          {verifiedReviews.count} verified-purchase {verifiedReviews.count === 1 ? 'review' : 'reviews'}
          {verifiedReviews.rating && verifiedReviews.rating > 0 ? (
            <> · {verifiedReviews.rating.toFixed(1)}★</>
          ) : null}
          <span aria-hidden>→</span>
        </button>
      )}
    </section>
  );
}
