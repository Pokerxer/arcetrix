import React from 'react';
import type { AdvertisedOffer } from 'commerce-core';

/**
 * Shared advertised-price text, audit 2026-12-04 ("Jameson Original —
 * inconsistent price presentation"). Every listing/ad surface shows ONE price
 * beside the bottle it belongs to:
 *
 *   variants differ in price → "From ₦8,200 · 20cl"
 *   variants price the same  → "₦26,000 · 70cl"
 *   unknown size             → "₦26,000" (never invents a size)
 *   unknown price            → renders nothing (never ₦0)
 *
 * Typography stays with the host surface (className props); this component only
 * fixes WHICH number and WHICH qualifier are shown, and keeps the size chip
 * visually quieter than the price. Data comes from the server payload via
 * commerce-core `advertisedPriceOf` — never hard-coded.
 */
export interface AdvertisedPriceProps {
  offer: AdvertisedOffer;
  /** Classes for the price span itself. */
  className?: string;
  /** Classes for the muted size qualifier; pass '' to inherit the price styling. */
  qualifierClassName?: string;
  /** Classes for the pre-discount strikethrough span. */
  originalClassName?: string;
}

const AdvertisedPrice: React.FC<AdvertisedPriceProps> = ({
  offer,
  className = 'text-gray-900',
  qualifierClassName = 'text-[10px] md:text-xs font-medium text-gray-500',
  originalClassName,
}) => {
  if (offer.price === null) return null;
  const amount = offer.price.toLocaleString('en-NG', { maximumFractionDigits: 2 });
  const showOriginal = !!originalClassName && offer.originalPrice !== null && offer.originalPrice > offer.price;
  return (
    <span className="inline-flex items-baseline gap-1 flex-wrap min-w-0">
      <span className={className}>
        {offer.isFrom ? 'From ' : ''}
        {offer.currencySymbol}
        {amount}
      </span>
      {showOriginal && (
        <span className={originalClassName}>
          {offer.currencySymbol}
          {(offer.originalPrice as number).toLocaleString('en-NG', { maximumFractionDigits: 2 })}
        </span>
      )}
      {offer.sizeLabel && (
        <span className={qualifierClassName}>· {offer.sizeLabel}</span>
      )}
    </span>
  );
};

export default AdvertisedPrice;
