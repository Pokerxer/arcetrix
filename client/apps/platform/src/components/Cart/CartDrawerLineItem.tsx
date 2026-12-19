'use client';

import React from 'react';
import Image from 'next/image';
import * as Icon from 'react-icons/pi';
import { motion } from 'framer-motion';
import { useMarket } from '@/context/MarketContext';
import { cartLineCurrency } from '@/lib/market/lineCurrency';
import {
  getEffectiveUnitPrice,
  getLineOriginPrice,
  type CartItem,
  type CartItemValidation,
} from '@/context/CartContext';
import { calculateDiscountPercentage } from '@/utils/product.utils';
import { visibleSizeLabel } from '@/lib/visibleSizeLabel';

interface CartDrawerLineItemProps {
  item: CartItem;
  validation: CartItemValidation | null;
  isRemoving: boolean;
  /** True once the shopper accepted the price/stock updates from the banner. */
  appliedUpdates: boolean;
  /** Stock/price validation is in flight — the stepper shows it. */
  validating: boolean;
  /** Position in the list — staggers the entry animation. */
  index: number;
  onQuantityChange: (cartItemId: string, quantity: number) => void;
  onRemove: (cartItemId: string) => void;
  onMoveToWishlist: (item: CartItem) => void;
}

const legacyFormatPrice = (price: number) => '₦' + price.toLocaleString();

const getItemImage = (item: CartItem): string | null => {
  if (item.primaryImage?.url) return item.primaryImage.url;
  if (item.thumbImage?.[0]) return item.thumbImage[0];
  if (item.images?.[0]?.url) return item.images[0].url;
  return null;
};

/**
 * One line in the mini-cart, extracted verbatim from ModalCart — same red
 * theme, validation badges, pack-price nudges and wishlist hand-off.
 */
const CartDrawerLineItem = ({
  item,
  validation,
  isRemoving,
  appliedUpdates,
  validating,
  index,
  onQuantityChange,
  onRemove,
  onMoveToWishlist,
}: CartDrawerLineItemProps) => {
  const { formatPrice: marketPrice } = useMarket();
  // Each line is priced in its own currency (old carts: naira) and converted for display.
  const formatPrice = (price: number) => marketPrice(price, legacyFormatPrice, cartLineCurrency(item));
  const imgSrc = getItemImage(item);
  const isOutOfStock = validation?.status === 'out_of_stock' || validation?.status === 'unavailable';
  const isPriceChanged = validation?.status === 'price_changed';
  const isQtyReduced = validation?.status === 'quantity_reduced';
  const isLowStock = !isOutOfStock && (validation?.isLowStock ?? false);
  const maxQty = validation?.maxQuantity ?? 99;
  // Pre-discount unit price, or null when this line isn't discounted.
  // Suppressed while a price change is pending: that banner is already
  // showing a before/after pair, and two struck-through numbers on one line
  // read as noise.
  const lineOrigin = (isPriceChanged && !appliedUpdates)
    ? null
    : getLineOriginPrice(item, validation);
  const lineDiscountPct = lineOrigin
    ? calculateDiscountPercentage(getEffectiveUnitPrice(item), lineOrigin)
    : 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: isRemoving ? 0 : 1, x: isRemoving ? 100 : 0, scale: isRemoving ? 0.9 : 1 }}
      exit={{ opacity: 0, x: 100, scale: 0.9 }}
      transition={{ delay: index * 0.05 }}
      className={`p-4 transition-colors ${isOutOfStock ? 'bg-gray-50 border-l-4 border-red-300' : 'hover:bg-gray-50'}`}
    >
      <div className="flex gap-4">
        {/* Image */}
        <div className={`relative w-20 h-20 md:w-24 md:h-24 flex-shrink-0 ${isOutOfStock ? 'grayscale opacity-40' : ''}`}>
          <div className="w-full h-full rounded-xl overflow-hidden bg-gradient-to-b from-gray-50 to-gray-100 border border-gray-100 flex items-center justify-center p-1">
            {imgSrc ? (
              <Image
                src={imgSrc}
                alt={item.name}
                fill
                className="object-contain p-1"
                sizes="96px"
              />
            ) : (
              <Icon.PiImage size={24} className="text-gray-300" />
            )}
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <span className={`font-semibold text-sm line-clamp-2 ${isOutOfStock ? 'text-gray-400 line-through decoration-red-300' : 'text-gray-900'}`}>
              {item.name}
            </span>
            <button
              onClick={() => onRemove(item.cartItemId)}
              disabled={isRemoving}
              className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 hover:bg-red-100 hover:text-red-500 transition-all flex-shrink-0"
            >
              <Icon.PiX size={14} />
            </button>
          </div>

          {/* Vendor & Size Tags */}
          {!isOutOfStock && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              {item.selectedVendor && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 px-2 py-0.5 rounded">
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
              {lineDiscountPct > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-white bg-green-600 px-2 py-0.5 rounded">
                  <Icon.PiTagFill size={10} />
                  {lineDiscountPct}% OFF
                </span>
              )}
            </div>
          )}

          {/* ── Out of Stock state ── */}
          {isOutOfStock ? (
            <div className="mt-2 space-y-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-red-500 px-2.5 py-1 rounded-full">
                  <Icon.PiProhibitBold size={12} />
                  Out of Stock
                </span>
                {visibleSizeLabel(item.selectedSizeLabel, item.selectedSize) && (
                  <span className="text-xs text-gray-400">{visibleSizeLabel(item.selectedSizeLabel, item.selectedSize)}</span>
                )}
              </div>
              <p className="text-xs text-gray-400">This item is no longer available.</p>
              <button
                onClick={() => onRemove(item.cartItemId)}
                disabled={isRemoving}
                className="flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg transition-colors"
              >
                <Icon.PiTrash size={12} />
                Remove from cart
              </button>
            </div>
          ) : (
            <>
              {/* Price-changed badge */}
              {isPriceChanged && !appliedUpdates && validation && (
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg w-fit border border-amber-200">
                  <Icon.PiArrowsClockwise size={13} />
                  Price updated:&nbsp;
                  <span className="line-through text-gray-400">{formatPrice(validation.oldPrice)}</span>
                  &nbsp;→&nbsp;
                  <span className={validation.currentPrice > validation.oldPrice ? 'text-red-600' : 'text-green-600'}>
                    {formatPrice(validation.currentPrice)}
                  </span>
                </div>
              )}
              {isQtyReduced && (
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-orange-700 bg-orange-50 px-2.5 py-1 rounded-lg w-fit">
                  <Icon.PiWarning size={13} />
                  Only {maxQty} available
                </div>
              )}
              {isLowStock && !isQtyReduced && (
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg w-fit">
                  <Icon.PiFireSimpleBold size={13} />
                  Almost gone — only {maxQty} left
                </div>
              )}

              {/* Quantity + Price */}
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                  <button
                    onClick={() => onQuantityChange(item.cartItemId, (item.quantity || 1) - 1)}
                    disabled={(item.quantity || 1) <= 1}
                    className="w-8 h-8 flex items-center justify-center hover:bg-red-50 hover:text-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Icon.PiMinusBold size={11} />
                  </button>
                  <span className="w-10 text-center text-sm font-bold text-gray-900">
                    {item.quantity || 1}
                  </span>
                  <button
                    onClick={() => onQuantityChange(item.cartItemId, (item.quantity || 1) + 1)}
                    disabled={validating || item.isGiftPackaging || (item.quantity || 1) >= maxQty}
                    title={maxQty < 99 ? `Max ${maxQty} in stock` : validating ? 'Checking stock…' : undefined}
                    className="w-8 h-8 flex items-center justify-center hover:bg-red-50 hover:text-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Icon.PiPlusBold size={11} />
                  </button>
                </div>
                <div className="text-right">
                  {isPriceChanged && !appliedUpdates && validation && (
                    <p className="text-xs text-gray-400 line-through">
                      {formatPrice((validation.oldPrice || 0) * (item.quantity || 1))}
                    </p>
                  )}
                  {lineOrigin && (
                    <p className="text-xs text-gray-400 line-through">
                      {formatPrice(lineOrigin * (item.quantity || 1))}
                    </p>
                  )}
                  <span className={`font-bold ${isPriceChanged && !appliedUpdates && validation ? (validation.currentPrice > validation.oldPrice ? 'text-red-600' : 'text-green-600') : 'text-gray-900'}`}>
                    {formatPrice((isPriceChanged && !appliedUpdates && validation ? validation.currentPrice : getEffectiveUnitPrice(item)) * (item.quantity || 1))}
                  </span>
                </div>
              </div>

              {/* Pack price tag / nudge */}
              {item.packUnitPrice && item.packThreshold ? (
                (item.quantity || 1) >= item.packThreshold ? (
                  <span className="inline-block mt-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
                    Pack price applied — {formatPrice(item.packUnitPrice)} each
                  </span>
                ) : (
                  <span className="inline-block mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                    Add {item.packThreshold - (item.quantity || 1)} more to pay {formatPrice(item.packUnitPrice)} each
                  </span>
                )
              ) : null}

              {/* Move to Wishlist */}
              <button
                onClick={() => onMoveToWishlist(item)}
                className="mt-2 text-xs text-gray-400 hover:text-red-600 transition-colors flex items-center gap-1"
              >
                <Icon.PiHeart size={12} />
                Move to Wishlist
              </button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default CartDrawerLineItem;
