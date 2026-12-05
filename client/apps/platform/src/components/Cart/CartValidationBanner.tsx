'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import { AnimatePresence, motion } from 'framer-motion';

interface CartValidationBannerProps {
  validating: boolean;
  issueCount: number;
  outOfStockCount: number;
  priceChangedCount: number;
  appliedUpdates: boolean;
  onRemoveOutOfStock: () => void;
  onAcceptPrices: () => void;
}

/**
 * Amber stock/price banner above the drawer's line items. Hidden while the
 * server validation is in flight or once the shopper accepted the updates.
 * Extracted from ModalCart verbatim.
 */
const CartValidationBanner = ({
  validating,
  issueCount,
  outOfStockCount,
  priceChangedCount,
  appliedUpdates,
  onRemoveOutOfStock,
  onAcceptPrices,
}: CartValidationBannerProps) => (
  <AnimatePresence>
    {!validating && issueCount > 0 && !appliedUpdates && (
      <motion.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        className="overflow-hidden shrink-0"
      >
        <div className="px-4 py-3 bg-amber-50 border-b border-amber-200">
          <div className="flex items-start gap-3">
            <Icon.PiWarning size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-800">
                Your cart needs attention
              </p>
              <p className="text-xs text-amber-700 mt-0.5">
                {outOfStockCount > 0 && `${outOfStockCount} item${outOfStockCount > 1 ? 's' : ''} out of stock. `}
                {priceChangedCount > 0 && `${priceChangedCount} item${priceChangedCount > 1 ? 's' : ''} have updated prices.`}
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              {outOfStockCount > 0 && (
                <button
                  onClick={onRemoveOutOfStock}
                  className="text-xs font-semibold text-red-700 bg-red-100 hover:bg-red-200 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Remove unavailable
                </button>
              )}
              {priceChangedCount > 0 && (
                <button
                  onClick={onAcceptPrices}
                  className="text-xs font-semibold text-amber-800 bg-amber-200 hover:bg-amber-300 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Accept prices
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

export default CartValidationBanner;
