'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import { motion } from 'framer-motion';
import { useFirstOrderPerk } from '@/context/FirstOrderPerkContext';
import { describeFreeShippingMeter, resolveStandingThresholds } from '@/lib/promoCopy';

interface CartFreeShippingProgressProps {
  cartTotal: number;
  formatPrice: (price: number) => string;
}

/**
 * Tenant-storefront free-shipping meter shown above the drawer's line items.
 * Extracted verbatim from ModalCart — same red gradient, same layout.
 *
 * Copy comes from the shared promo module (audit item 3): the meter targets
 * the Abuja/FCT standing threshold, taken from the server's perk probe when it
 * has loaded, and the label always names both program minimums and the
 * checkout confirmation instead of a bare "FREE shipping" promise.
 */
const CartFreeShippingProgress = ({
  cartTotal,
  formatPrice,
}: CartFreeShippingProgressProps) => {
  const { perk } = useFirstOrderPerk();
  const thresholds = resolveStandingThresholds(perk);
  const meter = describeFreeShippingMeter(cartTotal, thresholds, formatPrice);

  return (
    <div className="px-6 py-3.5 bg-red-50 border-b border-red-100">
      {meter.remaining > 0 ? (
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-gray-600">
              Add <span className="font-bold text-red-700">{formatPrice(meter.remaining)}</span>{' '}
              {meter.remainingTail}
            </span>
            <span className="text-red-700 font-semibold">{Math.round(meter.progress)}%</span>
          </div>
          <div className="w-full h-2 bg-red-100 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: meter.progress + '%' }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="h-full bg-gradient-to-r from-red-600 to-red-700 rounded-full"
            />
          </div>
        </div>
      ) : (
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="flex items-center gap-2 text-red-700 text-sm font-semibold"
        >
          <Icon.PiCheckCircleFill size={20} />
          {meter.unlockedLabel}
        </motion.div>
      )}
    </div>
  );
};

export default CartFreeShippingProgress;
