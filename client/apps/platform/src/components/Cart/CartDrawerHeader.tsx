'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';

interface CartDrawerHeaderProps {
  cartCount: number | null;
  validating: boolean;
  onClear: () => void;
  onClose: () => void;
}

/**
 * Mini-cart header (red gradient bar). Extracted from ModalCart verbatim.
 */
const CartDrawerHeader = ({
  cartCount,
  validating,
  onClear,
  onClose,
}: CartDrawerHeaderProps) => (
  <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-red-700 to-red-900 shrink-0">
    <div className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center">
        <Icon.PiShoppingCartFill className="text-white" size={22} />
      </div>
      <div>
        <h2 className="text-lg font-bold text-white">Shopping Cart</h2>
        <p className="text-xs text-red-200">
          {cartCount === null ? 'Loading your cart…' : `${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
          {validating && (
            <span className="ml-2 inline-flex items-center gap-1 opacity-80">
              <span className="w-2 h-2 bg-red-300 rounded-full animate-ping inline-block" />
              Checking availability…
            </span>
          )}
        </p>
      </div>
    </div>
    <div className="flex items-center gap-2">
      {cartCount !== null && cartCount > 0 && (
        <button
          onClick={onClear}
          className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white hover:bg-white/25 transition-all"
          title="Clear cart"
        >
          <Icon.PiTrash size={16} />
        </button>
      )}
      <button
        onClick={onClose}
        className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white hover:bg-white/25 transition-all hover:rotate-90"
        aria-label="Close cart"
      >
        <Icon.PiX size={18} />
      </button>
    </div>
  </div>
);

export default CartDrawerHeader;
