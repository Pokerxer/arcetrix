'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import { motion } from 'framer-motion';
import { useMarket } from '@/context/MarketContext';

interface CartDrawerEmptyStateProps {
  /** Navigates to the catalogue AND closes the drawer — never a dead click. */
  onContinue: () => void;
}

/**
 * Empty mini-cart. Only ever rendered once `cartStatus === 'loaded'` — during
 * loading the drawer shows CartSkeleton placeholders instead, so this state
 * can never flash before the saved lines arrive.
 */
const CartDrawerEmptyState = ({ onContinue }: CartDrawerEmptyStateProps) => {
  const { t } = useMarket();
  return (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex flex-col items-center justify-center min-h-full px-6 py-4 text-center"
  >
    <motion.div
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', delay: 0.2 }}
      className="w-28 h-28 shrink-0 rounded-full bg-red-50 flex items-center justify-center mb-6"
    >
      <Icon.PiShoppingCart size={52} className="text-red-200" />
    </motion.div>
    <h3 className="text-xl font-bold text-gray-900 mb-2">{t('cart.empty')}</h3>
    <p className="text-gray-500 mb-8 text-sm">{t('cart.emptyHint')}</p>
    <button
      onClick={onContinue}
      className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-br from-red-700 to-red-900 text-white font-semibold rounded-full hover:from-red-800 hover:to-red-950 transition-all hover:shadow-lg hover:-translate-y-0.5"
    >
      <Icon.PiShoppingBag size={18} />
      {t('cart.continue')}
    </button>
  </motion.div>
);
};

export default CartDrawerEmptyState;
