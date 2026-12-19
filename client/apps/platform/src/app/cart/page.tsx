'use client';

import { CopyCartToProcurement } from "@/components/Procurement/ProcurementActions";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import * as Icon from 'react-icons/pi';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart, getEffectiveUnitPrice, getLineOriginPrice, type CartItem } from '@/context/CartContext';
import { cartLineCurrency } from '@/lib/market/lineCurrency';
import { useCartDisplayTotals } from '@/components/Cart/useCartDisplayTotals';
import { calculateDiscountPercentage } from '@/utils/product.utils';
import { useWishlist } from '@/context/WishlistContext';
import { useModalWishlistContext } from '@/context/ModalWishlistContext';
import { viewItemListEvent, type GTagItem } from '@/lib/gtag';
import CartGiftOptions from '@/components/Merchandising/CartGiftOptions';
import CartCrossSellStrip from '@/components/Merchandising/CartCrossSellStrip';
import { clearGiftMessage, giftCheckoutPath, saveGiftMessage } from '@/lib/giftCartDraft';
import DrinkKit from '@/components/Merchandising/DrinkKit';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import RecommendedForYou from '@/components/Shop/RecommendedForYou';
import { FirstOrderPerkBanner } from '@/components/Banner';
import { useFirstOrderPerk } from '@/context/FirstOrderPerkContext';
import { describeFreeShippingMeter, resolveStandingThresholds } from '@/lib/promoCopy';
import CartSkeleton from '@/components/Cart/CartSkeleton';
import DeliveryEstimate from '@/components/Checkout/DeliveryEstimate';
import { visibleSizeLabel } from '@/lib/visibleSizeLabel';
import { formatNaira } from 'commerce-core';
import { useMarket } from '@/context/MarketContext';

// Shared NGN money style (commerce-core) — one formatter across the cart,
// wishlist, compare, account and order surfaces.
const legacyFormatPrice = (price: number) => formatNaira(price);

const CartPage = () => {
  const router = useRouter();
  const { t, formatPrice: marketPrice } = useMarket();
  // Totals arrive already in the market's currency (useCartDisplayTotals); a line's own
  // amounts are in that line's currency; the free-delivery meter is naira.
  const formatPrice = (price: number) => marketPrice(price, legacyFormatPrice);
  const lineMoney = (item: { currency?: string }, price: number) => marketPrice(price, legacyFormatPrice, cartLineCurrency(item));
  const nairaMoney = (price: number) => marketPrice(price, legacyFormatPrice, 'NGN');
  const { isMainSite } = useTenant();
  const { isAuthenticated } = useAuth();
  const {
    cartState, cartStatus, updateQuantity, removeFromCart, cartTotal, cartCount, clearCart,
    validationMap, validating, validateCartItems, applyValidationUpdates, syncCartToServer,
  } = useCart();
  const { addToWishlist } = useWishlist();
  const { openModalWishlist } = useModalWishlistContext();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [giftEnabled, setGiftEnabled] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [giftError, setGiftError] = useState('');
  const [startingGiftCheckout, setStartingGiftCheckout] = useState(false);
  const viewCartFired = useRef(false);
  const cartReady = isClient && cartStatus === 'loaded';
  const shouldValidate = cartReady && cartCount > 0;
  const deliveryItems = cartState.cartArray.flatMap(item => item.selectedSubProductId ? [{
    subProductId: item.selectedSubProductId, sizeId: item.selectedSizeId, quantity: item.quantity,
  }] : []);

  useEffect(() => {
    setIsClient(true);
    if (isMainSite && new URLSearchParams(window.location.search).get('gift') === '1') setGiftEnabled(true);
  }, [isMainSite]);

  useEffect(() => {
    if (isClient && cartState.cartArray.length > 0 && !viewCartFired.current) {
      viewCartFired.current = true;
      const items: GTagItem[] = cartState.cartArray.map((item) => ({
        item_id: item.sku ?? item.slug ?? item._id ?? item.id,
        item_name: item.name,
        price: item.price,
        quantity: item.quantity,
      }));
      viewItemListEvent({ item_list_id: 'cart', item_list_name: 'Cart', items });
    }
  }, [isClient, cartState.cartArray]);

  // Match the drawer and validate when the cart becomes loaded and populated.
  useEffect(() => {
    if (shouldValidate) validateCartItems();
  }, [shouldValidate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Helper: get validation result for a cart item
  const getValidation = (item: any) => {
    const key = `${item.selectedSubProductId}-${item.selectedSizeId ?? ''}`;
    return validationMap[key] ?? null;
  };

  // Count items with issues
  const issueItems = useMemo(() => {
    return cartState.cartArray.filter(item => {
      const v = getValidation(item);
      return v && v.status !== 'ok';
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartState.cartArray, validationMap]);

  const handleApplyUpdates = () => {
    applyValidationUpdates();
  };

  // Shared promo rules (audit item 3): thresholds come from the server's perk
  // probe when loaded; copy states both program minimums and checkout.
  const { perk: firstOrderPerk } = useFirstOrderPerk();
  const standingThresholds = useMemo(
    () => resolveStandingThresholds(firstOrderPerk),
    [firstOrderPerk],
  );
  const freeMeter = useMemo(
    () => describeFreeShippingMeter(cartTotal, standingThresholds, nairaMoney),
    [cartTotal, standingThresholds],
  );

  const handleQuantityChange = (cartItemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      handleRemove(cartItemId);
    } else {
      updateQuantity(cartItemId, newQuantity);
    }
  };

  // Kept identical to the cart drawer's — the two views must not disagree
  // about what the customer is saving.
  const lineSaving = (item: CartItem) => {
    const origin = getLineOriginPrice(item, getValidation(item));
    return origin ? (origin - getEffectiveUnitPrice(item)) * (item.quantity || 1) : 0;
  };
  const totalSavings = useMemo(() => {
    return cartState.cartArray.reduce((sum, item) => sum + lineSaving(item), 0);
  }, [cartState.cartArray, validationMap]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the shopper sees: unchanged in Nigeria; per-line converted elsewhere (null = no rate).
  const shown = useCartDisplayTotals(cartState.cartArray, cartTotal, totalSavings, lineSaving);
  const shownTotal = shown.total === null ? t('cart.calculatedAtCheckout') : formatPrice(shown.total);

  const handleRemove = async (cartItemId: string) => {
    setRemovingId(cartItemId);
    await new Promise(resolve => setTimeout(resolve, 300));
    removeFromCart(cartItemId);
    setRemovingId(null);
  };

  const handleMoveToWishlist = (item: any) => {
    addToWishlist(item);
    removeFromCart(item.cartItemId);
  };

  const handleClearCart = async () => {
    setRemovingId('all');
    await new Promise(resolve => setTimeout(resolve, 300));
    clearCart();
    try { clearGiftMessage(sessionStorage); } catch { /* Storage may be disabled. */ }
    setGiftEnabled(false);
    setGiftMessage('');
    setGiftError('');
    setRemovingId(null);
    setShowClearConfirm(false);
  };

  const getItemImage = (item: any) => {
    if (item.primaryImage?.url) return item.primaryImage.url;
    if (item.thumbImage?.[0]) return item.thumbImage[0];
    if (item.images?.[0]?.url) return item.images[0].url;
    return null;
  };

  const handleCheckout = async () => {
    if (startingGiftCheckout) return;
    const query = new URLSearchParams();
    if (isMainSite && giftEnabled) {
      query.set('gift', '1');
      if (cartState.cartArray.some(item => item.isGiftPackaging)) query.set('wrap', '1');
      if (giftMessage.trim()) {
        try {
          const id = crypto.randomUUID();
          if (!saveGiftMessage(sessionStorage, id, giftMessage)) throw new Error();
          query.set('draft', id);
        } catch {
          setGiftError('This browser could not carry your gift message to checkout. Clear it here and enter it at checkout.');
          return;
        }
      }
    }
    const checkoutPath = giftCheckoutPath(query);
    if (isAuthenticated && query.has('gift')) {
      setStartingGiftCheckout(true);
      try {
        if (!await syncCartToServer()) {
          setGiftError('Your gift options could not be saved to the cart. Try checkout again.');
          return;
        }
      } finally {
        setStartingGiftCheckout(false);
      }
    }
    router.push(checkoutPath);
  };

  // Never flash "Your cart is empty". The cart starts at [] and fills
  // asynchronously (localStorage rehydration, or the server cart once auth
  // resolves), so until `cartStatus === 'loaded'` an empty array means "we
  // don't know yet" — render line-item placeholders, not the empty state.
  // State machine: idle → loading → loaded(empty | items).
  if (!cartReady && cartCount === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="container mx-auto px-3 sm:px-4 py-6 sm:py-8">
          <CartSkeleton variant="page" rows={3} />
        </div>
      </div>
    );
  }

  if (cartCount === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="container mx-auto px-3 sm:px-4 py-8 sm:py-12">
          <div className="text-center py-12 sm:py-20">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', delay: 0.2 }}
              className="w-20 h-20 sm:w-28 sm:h-28 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-6"
            >
              <Icon.PiShoppingCart size={48} className="text-gray-300 sm:w-14 sm:h-14" />
            </motion.div>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-3">Your cart is empty</h2>
            <p className="text-gray-500 mb-6 max-w-md mx-auto px-4">
              Looks like you haven&apos;t added anything to your cart yet. Start shopping to fill it up!
            </p>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-colors"
            >
              <Icon.PiStorefront size={20} />
              Start Shopping
            </Link>
          </div>
          
          {isMainSite && <DrinkKit />}

          {/* Recommended For You Section - Empty Cart */}
          <div className="mt-8 mb-8 max-w-7xl mx-auto">
            <RecommendedForYou maxItems={6} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-3 sm:px-4 py-6 sm:py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-green-100 flex items-center justify-center">
              <Icon.PiShoppingCart className="text-green-600 w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{t('cart.title')}</h1>
              <p className="text-sm text-gray-500">
                {cartCount} {cartCount === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowClearConfirm(true)}
            className="text-sm text-gray-500 hover:text-red-500 transition-colors flex items-center gap-1"
          >
            <Icon.PiTrash size={16} />
            <span className="hidden sm:inline">Clear All</span>
          </button>
        </div>

        {isMainSite && <CopyCartToProcurement lines={cartState.cartArray.map(item => ({
          product: item.selectedProductId || item._id,
          name: item.name, quantity: item.quantity, unit: 'bottle',
          size: item.selectedSizeLabel || item.selectedSize,
          image: getItemImage(item) || undefined,
        }))} />}
        {/* First-order free delivery — hidden unless this shopper can claim it */}
        <div className="mb-4 empty:mb-0">
          <FirstOrderPerkBanner variant="card" subtotal={cartTotal} returnTo="/cart" />
        </div>

        {/* Validation Banner */}
        <AnimatePresence>
          {!validating && issueItems.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
            >
              <div className="flex items-start gap-3 flex-1">
                <Icon.PiWarningCircleBold size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-900 text-sm">
                    {issueItems.some(i => !getValidation(i)?.available)
                      ? 'Some items are no longer available'
                      : 'Some items have been updated'}
                  </p>
                  <p className="text-xs text-amber-700 mt-0.5">
                    Prices or stock levels have changed since you added these items.
                    Review the details below and apply updates to your cart.
                  </p>
                </div>
              </div>
              <button
                onClick={handleApplyUpdates}
                className="flex-shrink-0 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                Apply Updates
              </button>
            </motion.div>
          )}
          {validating && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mb-4 flex items-center gap-2 text-sm text-gray-500 bg-gray-50 border border-gray-100 rounded-xl px-4 py-3"
            >
              <div className="w-4 h-4 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin flex-shrink-0" />
              Checking stock and prices…
            </motion.div>
          )}
        </AnimatePresence>

        {isMainSite && <>
          <CartGiftOptions enabled={giftEnabled} message={giftMessage} onMessage={value => { setGiftMessage(value); setGiftError(''); }}
            onToggle={() => {
              if (giftEnabled) {
                cartState.cartArray.filter(item => item.isGiftPackaging).forEach(item => removeFromCart(item.cartItemId));
                setGiftError('');
              }
              setGiftEnabled(enabled => !enabled);
            }} />
        </>}

        {/* Tenant cart delivery estimate */}
        {!isMainSite && (
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl sm:rounded-2xl p-4 mb-6 border border-green-100">
          {freeMeter.remaining > 0 ? (
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-gray-600">
                  Add <span className="font-bold text-green-600">{nairaMoney(freeMeter.remaining)}</span>{' '}
                  {freeMeter.remainingTail}
                </span>
                <span className="text-green-600 font-medium">{Math.round(freeMeter.progress)}%</span>
              </div>
              <div className="w-full h-2.5 bg-white rounded-full overflow-hidden shadow-inner">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: freeMeter.progress + '%' }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-green-600">
              <motion.div
                animate={{ rotate: [0, 360] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
              >
                <Icon.PiCheckCircle size={24} />
              </motion.div>
              <span className="font-semibold">{freeMeter.unlockedLabel}</span>
            </div>
          )}
        </div>
        )}

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Cart Items */}
          <div className="flex-1">
            <div className="bg-white rounded-xl sm:rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <AnimatePresence mode="popLayout">
                {cartState.cartArray.map((item, index) => {
                  const isRemoving = removingId === item.cartItemId;
                  const imageUrl = getItemImage(item);

                  const validation = getValidation(item);
                  const isOutOfStock = validation && !validation.available;
                  const isPriceChanged = validation?.status === 'price_changed';
                  const isQtyReduced = validation?.status === 'quantity_reduced';
                  const isLowStock = !isOutOfStock && (validation?.isLowStock ?? false);
                  const maxQty = validation?.maxQuantity ?? 99;
                  // Pre-discount unit price, or null when the line isn't
                  // discounted. Same rule the drawer uses.
                  const lineOrigin = isPriceChanged ? null : getLineOriginPrice(item, validation);
                  const lineDiscountPct = lineOrigin
                    ? calculateDiscountPercentage(getEffectiveUnitPrice(item), lineOrigin)
                    : 0;

                  return (
                    <motion.div
                      key={item.cartItemId}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{
                        opacity: isRemoving ? 0 : 1,
                        y: isRemoving ? -20 : 0,
                        scale: isRemoving ? 0.95 : 1
                      }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: index * 0.05 }}
                      className={`p-3 sm:p-4 ${index > 0 ? 'border-t border-gray-100' : ''} ${isOutOfStock ? 'opacity-60' : ''}`}
                    >
                      <div className="flex gap-3 sm:gap-4">
                        {/* Product Image */}
                        <Link
                          href={`/product/${item.slug}`}
                          className="relative w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0"
                        >
                          <div className="w-full h-full rounded-xl overflow-hidden bg-gray-100">
                            {imageUrl ? (
                              <Image
                                src={imageUrl}
                                alt={item.name}
                                fill
                                className="object-cover hover:scale-105 transition-transform duration-300"
                                sizes="96px"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Icon.PiImage size={24} className="text-gray-300" />
                              </div>
                            )}
                          </div>
                        </Link>

                        {/* Product Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/product/${item.slug}`}
                              className="font-semibold text-gray-900 text-sm sm:text-base line-clamp-2 hover:text-green-600 transition-colors"
                            >
                              {item.name}
                            </Link>
                            <button
                              onClick={() => handleRemove(item.cartItemId)}
                              disabled={isRemoving}
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 hover:bg-red-100 hover:text-red-500 transition-all duration-200 flex-shrink-0"
                            >
                              <Icon.PiX size={14} />
                            </button>
                          </div>

                          {/* Vendor & Size Tags */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {item.selectedVendor && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 bg-orange-50 px-2 py-0.5 rounded">
                                <Icon.PiStorefront size={10} />
                                {item.selectedVendor}
                              </span>
                            )}
                            {visibleSizeLabel(item.selectedSizeLabel, item.selectedSize) && (
                              <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                {visibleSizeLabel(item.selectedSizeLabel, item.selectedSize)}
                              </span>
                            )}
                            {item.selectedColor && (
                              <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                {item.selectedColor}
                              </span>
                            )}
                            {/* Validation status badges */}
                            {isOutOfStock && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-100 px-2 py-0.5 rounded">
                                <Icon.PiWarningCircleBold size={10} /> Out of Stock
                              </span>
                            )}
                            {isPriceChanged && validation && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded">
                                <Icon.PiArrowUpBold size={10} />
                                Price updated: {lineMoney(item, validation.currentPrice)}
                              </span>
                            )}
                            {isQtyReduced && validation?.maxQuantity != null && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded">
                                <Icon.PiInfoBold size={10} />
                                Only {validation.maxQuantity} left
                              </span>
                            )}
                            {isLowStock && !isQtyReduced && validation?.maxQuantity != null && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded">
                                <Icon.PiFireSimpleBold size={10} />
                                Almost gone — only {validation.maxQuantity} left
                              </span>
                            )}
                            {lineDiscountPct > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-white bg-green-600 px-2 py-0.5 rounded">
                                <Icon.PiTagFill size={10} />
                                {lineDiscountPct}% OFF
                              </span>
                            )}
                          </div>

                          {/* Price & Quantity */}
                          <div className="flex items-center justify-between mt-2 sm:mt-3">
                            {/* Quantity Controls — disabled if out of stock */}
                            {isOutOfStock ? (
                              <span className="text-xs text-red-500 font-medium">Remove this item to continue</span>
                            ) : (
                              <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                                <button
                                  onClick={() => handleQuantityChange(item.cartItemId, (item.quantity || 1) - 1)}
                                  disabled={(item.quantity || 1) <= 1}
                                  className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
                                >
                                  <Icon.PiMinusBold size={12} />
                                </button>
                                <span className="w-10 text-center text-sm font-semibold">
                                  {item.quantity || 1}
                                </span>
                                <button
                                  onClick={() => handleQuantityChange(item.cartItemId, (item.quantity || 1) + 1)}
                                  disabled={item.isGiftPackaging || (item.quantity || 1) >= maxQty}
                                  title={maxQty < 99 ? `Max ${maxQty} available` : undefined}
                                  className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
                                >
                                  <Icon.PiPlusBold size={12} />
                                </button>
                              </div>
                            )}

                            {/* Price */}
                            <div className="text-right">
                              {lineOrigin && (
                                <p className="text-xs text-gray-400 line-through">
                                  {lineMoney(item, lineOrigin * (item.quantity || 1))}
                                </p>
                              )}
                              <span className="font-bold text-gray-900 text-sm sm:text-base">
                                {lineMoney(item, getEffectiveUnitPrice(item) * (item.quantity || 1))}
                              </span>
                            </div>
                          </div>

                          {/* Pack price tag / nudge — suppressed when the seller
                              can't fulfil a whole pack, so we never dangle a
                              rate this line can't reach. */}
                          {item.packUnitPrice && item.packThreshold && maxQty >= item.packThreshold ? (
                            (item.quantity || 1) >= item.packThreshold ? (
                              <span className="inline-block mt-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
                                Pack price applied — {lineMoney(item, item.packUnitPrice)} each
                              </span>
                            ) : (
                              <span className="inline-block mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                                Add {item.packThreshold - (item.quantity || 1)} more to pay {lineMoney(item, item.packUnitPrice)} each
                              </span>
                            )
                          ) : null}

                          {/* Move to Wishlist */}
                          <button
                            onClick={() => handleMoveToWishlist(item)}
                            className="mt-2 text-xs text-gray-500 hover:text-red-500 transition-colors flex items-center gap-1"
                          >
                            <Icon.PiHeart size={12} />
                            Move to Wishlist
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            <CartCrossSellStrip />

            {isMainSite && <DrinkKit />}

            {/* Continue Shopping */}
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 mt-4 text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              <Icon.PiArrowLeft size={16} />
              {t('cart.continue')}
            </Link>
          </div>

          {/* Order Summary */}
          <div className="lg:w-80">
            <div className="bg-white rounded-xl sm:rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-6 sticky top-4">
              <h2 className="text-lg font-bold text-gray-900 mb-4">{t('checkout.orderSummary')}</h2>
              
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">{t('cart.subtotal')} ({cartCount} {t('cart.items')})</span>
                  <span className="font-medium">{shownTotal}</span>
                </div>
                {shown.savings > 0 && (
                  <div className="flex justify-between">
                    <span className="inline-flex items-center gap-1.5 text-green-700 font-semibold">
                      <Icon.PiTagFill size={14} />
                      Discount savings
                    </span>
                    <span className="font-semibold text-green-700">−{formatPrice(shown.savings)}</span>
                  </div>
                )}
                {isMainSite && deliveryItems.length === cartState.cartArray.length ? (
                  <DeliveryEstimate items={deliveryItems} />
                ) : <div className="flex justify-between">
                  <span className="text-gray-500">Shipping</span>
                  <span className="font-medium">
                    Calculated at checkout
                  </span>
                </div>}
                <div className="flex justify-between text-xs text-gray-400">
                  <span>Tax</span>
                  <span>Calculated at checkout</span>
                </div>
              </div>

              <div className="border-t border-gray-100 my-4"></div>

              <div className="flex justify-between text-base font-bold mb-6">
                <span>{isMainSite ? t('cart.subtotalBeforeDelivery') : t('cart.total')}</span>
                <span>{shownTotal}</span>
              </div>

              {giftError && <p role="alert" className="mb-3 text-sm text-red-700">{giftError}</p>}
              <button
                onClick={handleCheckout}
                disabled={startingGiftCheckout}
                className="w-full py-3 sm:py-4 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Icon.PiLockKey size={18} />
                {startingGiftCheckout ? 'Saving gift options…' : t('cart.proceed')}
              </button>

              <div className="mt-4 flex items-center justify-center gap-2 text-xs text-gray-400">
                <Icon.PiLock size={14} />
                <span>Secure checkout</span>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile persistent checkout — pinned above the bottom nav for the
            whole scroll, so the CTA is reachable without scrolling to the
            summary. z-[60] sits above the floating launchers (z-[45]/z-[55]);
            the transparent click-through spacer keeps the bottom nav tappable
            underneath. */}
        <div className="lg:hidden sticky bottom-0 z-[60] pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md border-t border-gray-100 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] px-3 sm:px-4 pointer-events-auto">
            <div className="flex items-center gap-3 py-3">
              <div className="min-w-0">
                <p className="text-xs text-gray-500 leading-tight">
                  {isMainSite ? t('cart.subtotalBeforeDelivery') : t('cart.total')}
                </p>
                <p className="text-sm font-bold text-gray-900 truncate">
                  {shownTotal}
                </p>
              </div>
              <button
                onClick={handleCheckout}
                disabled={startingGiftCheckout}
                className="flex-1 min-w-0 py-3 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Icon.PiLockKey size={18} />
                <span className="truncate">
                  {startingGiftCheckout ? 'Saving gift options…' : 'Checkout'}
                </span>
              </button>
            </div>
          </div>
          {/* Keep the fixed bottom nav visible and tappable below the bar. */}
          <div className="h-[calc(52px+env(safe-area-inset-bottom))]" />
        </div>
      </div>

      {/* Recommended For You */}
      {isClient ? (
        <div className="mt-8 mb-8 max-w-7xl mx-auto px-4">
          <RecommendedForYou maxItems={6} />
        </div>
      ) : null}

      {/* Clear Cart Confirmation Modal */}
      <AnimatePresence>
        {showClearConfirm && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
              onClick={() => setShowClearConfirm(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full mx-4 z-50 shadow-2xl"
            >
              <div className="text-center">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                  <Icon.PiWarning size={28} className="text-red-500 sm:w-8 sm:h-8" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-2">Clear Cart?</h3>
                <p className="text-gray-600 mb-6">
                  Are you sure you want to remove all {cartCount} items from your cart?
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowClearConfirm(false)}
                    className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleClearCart}
                    className="flex-1 px-6 py-3 bg-red-500 text-white font-semibold rounded-lg hover:bg-red-600 transition-colors"
                  >
                    Clear All
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CartPage;
