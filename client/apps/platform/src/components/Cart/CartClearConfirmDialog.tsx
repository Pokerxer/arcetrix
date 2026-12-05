'use client';

import { useId, useRef } from 'react';
import * as Icon from 'react-icons/pi';
import { motion } from 'framer-motion';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface CartClearConfirmDialogProps {
  open: boolean;
  cartCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

const CartClearConfirmDialog = ({ open, cartCount, onCancel, onConfirm }: CartClearConfirmDialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useFocusTrap(dialogRef, open, true);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onCancel}
      />
      <motion.div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-8 text-center shadow-2xl"
      >
        <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
          <Icon.PiWarning size={30} className="text-red-600" />
        </div>
        <h3 id={titleId} className="text-xl font-bold text-gray-900 mb-2">Clear Cart?</h3>
        <p id={descriptionId} className="text-gray-500 text-sm mb-6">
          Remove all {cartCount} {cartCount === 1 ? 'item' : 'items'} from your cart?
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 px-4 py-2.5 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-colors text-sm"
          >
            Clear All
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default CartClearConfirmDialog;
