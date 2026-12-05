'use client';

import React from 'react';

interface CartSkeletonProps {
  /** 'drawer' matches the mini-cart rows, 'page' the full-cart page rows. */
  variant?: 'drawer' | 'page';
  rows?: number;
}

/**
 * Line-item placeholders shown while the cart is still resolving its real
 * contents (persisted-store rehydration or the server-cart fetch). Rendering
 * this — instead of the empty state — while `cartStatus !== 'loaded'` is what
 * stops "Your cart is empty" from flashing before saved products appear.
 * Styling mirrors the live card rows: 20/24px image block, name line, tag
 * chips, quantity stepper, price — same radii and grays, pulsing.
 */
const CartSkeleton = ({ variant = 'page', rows = 3 }: CartSkeletonProps) => {
  const rowClass = variant === 'drawer' ? 'p-4' : 'p-3 sm:p-4';

  return (
    <div role="status" aria-label="Loading your cart…" aria-live="polite">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className={`${rowClass} ${index > 0 ? 'border-t border-gray-100' : ''}`}
        >
          <div className="flex gap-3 sm:gap-4 animate-pulse">
            {/* Image block — same footprint as the real line's image */}
            <div className="w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0 rounded-xl bg-gradient-to-b from-gray-100 to-gray-200" />

            {/* Info column — name, tag chips, quantity + price */}
            <div className="flex-1 min-w-0 py-0.5">
              <div className="h-4 w-3/4 max-w-[220px] rounded bg-gray-200" />
              <div className="flex gap-1.5 mt-2">
                <div className="h-4 w-16 rounded bg-gray-100" />
                <div className="h-4 w-12 rounded bg-gray-100" />
              </div>
              <div className="flex items-center justify-between mt-3">
                <div className="h-8 w-24 rounded-lg bg-gray-100" />
                <div className="h-4 w-20 rounded bg-gray-100" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default CartSkeleton;
