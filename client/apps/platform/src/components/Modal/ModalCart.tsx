'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useTenant } from '@/context/TenantContext';
import { useModalCartContext } from '@/context/ModalCartContext';
import { useCart, getEffectiveUnitPrice, getLineOriginPrice, type CartItem, type CartItemValidation } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useModalWishlistContext } from '@/context/ModalWishlistContext';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import CartCrossSellStrip from '@/components/Merchandising/CartCrossSellStrip';
import CartSkeleton from '@/components/Cart/CartSkeleton';
import CartDrawerEmptyState from '@/components/Cart/CartDrawerEmptyState';
import CartDrawerFooter from '@/components/Cart/CartDrawerFooter';
import { useCartDisplayTotals } from '@/components/Cart/useCartDisplayTotals';
import CartDrawerHeader from '@/components/Cart/CartDrawerHeader';
import CartDrawerLineItem from '@/components/Cart/CartDrawerLineItem';
import CartFreeShippingProgress from '@/components/Cart/CartFreeShippingProgress';
import { useMarket } from '@/context/MarketContext';
import CartValidationBanner from '@/components/Cart/CartValidationBanner';
import CartClearConfirmDialog from '@/components/Cart/CartClearConfirmDialog';

const ModalCart = () => {
  // Free-delivery meter thresholds are naira; another market hides it.
  const { international } = useMarket();
  const { isModalOpen, closeModalCart } = useModalCartContext();
  const {
    cartState, cartStatus = 'loaded', updateQuantity, removeFromCart, cartTotal, cartCount, clearCart,
    validationMap, validating, validateCartItems, applyValidationUpdates,
  } = useCart();
  const { addToWishlist } = useWishlist();
  const { openModalWishlist } = useModalWishlistContext();
  const router = useRouter();
  const { isMainSite } = useTenant();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [appliedUpdates, setAppliedUpdates] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const cartReady = cartStatus === 'loaded';
  const hasItems = cartReady && cartCount > 0;
  const shouldValidate = isModalOpen && hasItems;
  const clearConfirmOpen = shouldValidate && showClearConfirm;

  // Mobile detection — kept in sync with the lg breakpoint the MobileBottomNav
  // uses. Initialised lazily (this component renders client-only) so the
  // drawer never mounts one frame in the wrong variant.
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Validate on open, including when saved items resolve after the drawer opens.
  useEffect(() => {
    if (shouldValidate) {
      setAppliedUpdates(false);
      validateCartItems();
    }
  }, [shouldValidate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!shouldValidate) setShowClearConfirm(false);
  }, [shouldValidate]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (clearConfirmOpen) setShowClearConfirm(false);
      else closeModalCart();
    };
    if (!isModalOpen) return;
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isModalOpen, clearConfirmOpen, closeModalCart]);

  useEffect(() => {
    if (!isModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [isModalOpen]);

  // Keyboard focus: land inside the drawer on open and cycle Tab within it.
  useFocusTrap(modalRef, isModalOpen);

  useEffect(() => {
    if (isModalOpen && !clearConfirmOpen && document.activeElement === document.body) {
      modalRef.current?.focus({ preventScroll: true });
    }
  }, [isModalOpen, clearConfirmOpen, hasItems]);

  // Get validation info for a single item
  const getValidation = (item: CartItem): CartItemValidation | null => {
    const key = `${item.selectedSubProductId}-${item.selectedSizeId ?? ''}`;
    return validationMap[key] ?? null;
  };

  // Validation can outlive a removed line. Only current lines can block checkout.
  const currentValidations = cartState.cartArray.map(getValidation);
  const issueCount = currentValidations.filter(v => v && v.status !== 'ok').length;
  const outOfStockCount = currentValidations.filter(v => v && !v.available).length;
  const priceChangedCount = currentValidations.filter(v => v?.status === 'price_changed').length;

  // What the cart is saving the customer against the pre-discount prices. Only
  // counts lines the server confirms are discounted, so it can never advertise
  // a saving the checkout won't honour.
  const lineSaving = (item: CartItem) => {
    const origin = getLineOriginPrice(item, getValidation(item));
    return origin ? (origin - getEffectiveUnitPrice(item)) * (item.quantity || 1) : 0;
  };
  const totalSavings = useMemo(() => {
    return cartState.cartArray.reduce((sum, item) => sum + lineSaving(item), 0);
  }, [cartState.cartArray, validationMap]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the shopper sees: unchanged in Nigeria; per-line converted elsewhere.
  const shown = useCartDisplayTotals(cartState.cartArray, cartTotal, totalSavings, lineSaving);

  const handleQuantityChange = (cartItemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      handleRemove(cartItemId);
      return;
    }
    // Hard guard: never allow setting qty beyond the validated stock
    const item = cartState.cartArray.find(i => i.cartItemId === cartItemId);
    if (item) {
      const v = getValidation(item);
      const cap = v?.maxQuantity ?? Infinity;
      if (newQuantity > cap) return;
    }
    updateQuantity(cartItemId, newQuantity);
  };

  const handleRemove = async (cartItemId: string) => {
    setRemovingId(cartItemId);
    await new Promise(resolve => setTimeout(resolve, 300));
    removeFromCart(cartItemId);
    setRemovingId(null);
  };

  const handleRemoveAllOutOfStock = () => {
    cartState.cartArray.forEach(item => {
      const v = getValidation(item);
      if (v && !v.available) removeFromCart(item.cartItemId);
    });
  };

  const handleAcceptUpdates = () => {
    applyValidationUpdates();
    setAppliedUpdates(true);
  };

  const handleMoveToWishlist = (item: CartItem) => {
    addToWishlist(item);
    removeFromCart(item.cartItemId);
    closeModalCart();
    openModalWishlist();
  };

  const handleClearCart = async () => {
    setRemovingId('all');
    await new Promise(resolve => setTimeout(resolve, 300));
    clearCart();
    setRemovingId(null);
    setShowClearConfirm(false);
  };

  const handleCheckout = () => {
    // Block checkout if there are unresolved issues
    if (issueCount > 0) return;
    closeModalCart();
    router.push('/checkout');
  };

  // "Continue Shopping" goes to the catalogue and closes the drawer in the
  // same click — closing alone left shoppers stuck where they were.
  const handleContinueShopping = () => {
    closeModalCart();
    router.push('/shop');
  };

  return (
    <AnimatePresence>
      {isModalOpen && (
        <>
          {/* Backdrop — above the floating launchers (z-[55]) so nothing
              floats over the drawer's checkout footer. */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
            onClick={closeModalCart}
          />

          {/* Drawer — pinned inside the viewport on every breakpoint:
              mobile is a bottom sheet with a vh→dvh fallback height, desktop
              a right-hand column capped at max-w-lg. */}
          <motion.div
            ref={modalRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Shopping cart"
            aria-hidden={clearConfirmOpen || undefined}
            inert={clearConfirmOpen}
            initial={isMobile ? { y: '100%' } : { x: '100%', opacity: 0.5 }}
            animate={isMobile ? { y: 0 } : { x: 0, opacity: 1 }}
            exit={isMobile ? { y: '100%' } : { x: '100%', opacity: 0.5 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className={isMobile
              ? "cart-drawer-sheet fixed bottom-0 inset-x-0 bg-white shadow-2xl z-[60] flex flex-col rounded-t-[28px] overflow-hidden outline-none"
              : "fixed top-0 right-0 h-full w-full max-w-lg bg-white shadow-2xl z-[60] flex flex-col overflow-hidden outline-none"}
          >
            {/* Drag handle (mobile only) */}
            {isMobile && (
              <div className="flex justify-center pt-2.5 pb-1 shrink-0">
                <div className="w-10 h-1.5 rounded-full bg-gray-300" />
              </div>
            )}

            {/* Header */}
            <CartDrawerHeader
              cartCount={cartReady ? cartCount : null}
              validating={hasItems && validating}
              onClear={() => setShowClearConfirm(true)}
              onClose={closeModalCart}
            />

            {/* Content */}
            <div className="flex-1 overflow-y-auto min-h-0 overscroll-contain">
              {!cartReady ? (
                <CartSkeleton variant="drawer" rows={3} />
              ) : !hasItems ? (
                <CartDrawerEmptyState onContinue={handleContinueShopping} />
              ) : (
                <div className="divide-y divide-gray-100">
                  <CartValidationBanner
                    validating={validating}
                    issueCount={issueCount}
                    outOfStockCount={outOfStockCount}
                    priceChangedCount={priceChangedCount}
                    appliedUpdates={appliedUpdates}
                    onRemoveOutOfStock={handleRemoveAllOutOfStock}
                    onAcceptPrices={handleAcceptUpdates}
                  />
                  {!isMainSite && !international && (
                    <CartFreeShippingProgress cartTotal={cartTotal} formatPrice={(price) => '₦' + price.toLocaleString()} />
                  )}
                  <AnimatePresence mode="popLayout">
                    {cartState.cartArray.map((item, index) => (
                      <CartDrawerLineItem
                        key={item.cartItemId}
                        item={item}
                        index={index}
                        validation={getValidation(item)}
                        isRemoving={removingId === item.cartItemId}
                        appliedUpdates={appliedUpdates}
                        validating={validating}
                        onQuantityChange={handleQuantityChange}
                        onRemove={handleRemove}
                        onMoveToWishlist={handleMoveToWishlist}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}
              {/* Cross-sell strip (phase 1, reused as-is) — inside the items
                  area so it scrolls with the cart lines. It hides itself when
                  there is nothing to suggest, and quick-add keeps the drawer
                  open because it adds without navigating. */}
              {hasItems && (
                <div className="px-4 pb-4">
                  <CartCrossSellStrip />
                </div>
              )}
            </div>

            {/* Footer — persistent checkout CTA whenever there are items */}
            {hasItems && (
              <CartDrawerFooter
                cartCount={cartCount}
                cartTotal={shown.total}
                thresholdTotal={cartTotal}
                totalSavings={shown.savings}
                issueCount={issueCount}
                validating={validating}
                isMainSite={isMainSite}
                onCheckout={handleCheckout}
                onViewFullCart={closeModalCart}
              />
            )}
          </motion.div>

          {/* Clear Cart Confirmation */}
          <CartClearConfirmDialog
            open={clearConfirmOpen}
            cartCount={cartCount}
            onCancel={() => setShowClearConfirm(false)}
            onConfirm={handleClearCart}
          />
        </>
      )}
    </AnimatePresence>
  );
};

export default ModalCart;
