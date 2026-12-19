'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import * as Icon from 'react-icons/pi';
import { AnimatePresence, motion } from 'framer-motion';
import { useMarket } from '@/context/MarketContext';

const FREE_DELIVERY_THRESHOLD = 2_000_000;

interface CartDrawerFooterProps {
  cartCount: number;
  /** Subtotal as shown: naira in Nigeria; outside Nigeria each line converted to the market's
   *  currency before summing (useCartDisplayTotals). Null = a line has no live rate. */
  cartTotal: number | null;
  /** The lines' own-currency subtotal (naira) for the free-delivery threshold; defaults to cartTotal. */
  thresholdTotal?: number;
  /** Server-confirmed discount savings across all lines. */
  totalSavings: number;
  /** Lines with unresolved stock/price issues — checkout is blocked until 0. */
  issueCount: number;
  validating: boolean;
  isMainSite: boolean;
  onCheckout: () => void;
  /** Closes the drawer before the "View Full Cart" navigation. */
  onViewFullCart: () => void;
}

/**
 * Drawer footer: order note, subtotal summary and the checkout CTA.
 * Rendered whenever the cart has items — it is the shrink-0 bottom block of
 * the drawer column, so checkout is permanently reachable without scrolling.
 * Delivery and tax stay deferred to checkout; the microcopy says so honestly.
 */
const CartDrawerFooter = ({
  cartCount,
  cartTotal,
  thresholdTotal,
  totalSavings,
  issueCount,
  validating,
  isMainSite,
  onCheckout,
  onViewFullCart,
}: CartDrawerFooterProps) => {
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);

  const shipping = (thresholdTotal ?? cartTotal ?? 0) >= FREE_DELIVERY_THRESHOLD ? 0 : 2500;
  const { t, formatPrice: marketPrice, convert } = useMarket();
  const formatPrice = (price: number) => marketPrice(price, (p) => '₦' + p.toLocaleString());
  // The flat delivery fee is naira; shown (and added) in the market's currency elsewhere.
  const shippingShown = convert(shipping, 'NGN');
  const totalText = (extra: number) => cartTotal === null ? t('cart.calculatedAtCheckout') : formatPrice(cartTotal + extra);

  return (
    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex max-h-[max(10rem,60%)] shrink-0 flex-col border-t border-gray-100 bg-gray-50 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {/* Order Note */}
        <div className="px-6 py-3 border-b border-gray-200">
          <button
            onClick={() => setNoteOpen((o) => !o)}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-red-700 transition-colors"
            aria-expanded={noteOpen}
          >
            <Icon.PiNotePencil size={16} />
            <span>{t('cart.addNote')}</span>
            <Icon.PiCaretDown className={`transition-transform ${noteOpen ? 'rotate-180' : ''}`} size={14} />
          </button>
          <AnimatePresence initial={false}>
            {noteOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('cart.notePlaceholder')}
                  className="w-full mt-2 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-300 resize-none"
                  rows={2}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Summary */}
        <div className="p-5 pb-0 space-y-2.5">
          <div className="flex justify-between text-sm text-gray-600">
            <span>{t('cart.subtotal')} ({cartCount} {cartCount === 1 ? t('cart.item') : t('cart.items')})</span>
            <span className="font-semibold text-gray-900">{totalText(0)}</span>
          </div>
          {totalSavings > 0 && (
            <div className="flex justify-between text-sm">
              <span className="inline-flex items-center gap-1.5 text-green-700 font-semibold">
                <Icon.PiTagFill size={14} />
                {t('cart.discountSavings')}
              </span>
              <span className="font-semibold text-green-700">−{formatPrice(totalSavings)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm text-gray-600">
            <span>{t('cart.shipping')}</span>
            <span className="font-semibold">
              {isMainSite ? t('cart.calculatedAtCheckout') : shipping === 0
                ? <span className="text-red-700">{t('cart.free')}</span>
                : formatPrice(shippingShown)}
            </span>
          </div>
          {/* Same honest deferral the full cart page shows — the two views must
              not disagree about what is and isn't included yet. */}
          <div className="flex justify-between text-xs text-gray-400">
            <span>{t('cart.tax')}</span>
            <span>{t('cart.calculatedAtCheckout')}</span>
          </div>
          <div className="flex justify-between items-center pt-2.5 border-t border-gray-200">
            <span className="font-bold text-gray-900">{isMainSite ? t('cart.subtotalBeforeDelivery') : t('cart.total')}</span>
            <span className="text-2xl font-black text-gray-900">
              {totalText(isMainSite ? 0 : shippingShown)}
            </span>
          </div>
        </div>
      </div>


      <div className="shrink-0 space-y-2.5 px-5 pb-5 pt-3.5">
        <button
          onClick={onCheckout}
          disabled={issueCount > 0 || validating}
          className="w-full py-3.5 bg-gradient-to-br from-red-700 to-red-900 text-white font-bold rounded-xl hover:from-red-800 hover:to-red-950 transition-all hover:shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {validating ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              {t('cart.checkingCart')}
            </>
          ) : issueCount > 0 ? (
            <>
              <Icon.PiWarning size={18} />
              {t(issueCount > 1 ? 'cart.resolveMany' : 'cart.resolveOne', { count: issueCount })}
            </>
          ) : (
            <>
              <Icon.PiLockKey size={18} />
              {t('cart.proceed')}
            </>
          )}
        </button>
        <Link
          href="/cart"
          onClick={onViewFullCart}
          className="w-full py-3 border-2 border-gray-200 text-gray-700 font-semibold rounded-xl hover:border-red-700 hover:text-red-700 transition-all text-center block text-sm"
        >
          {t('cart.viewFull')}
        </Link>
      </div>
    </motion.div>
  );
};

export default CartDrawerFooter;
