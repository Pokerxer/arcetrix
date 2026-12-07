'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import * as Icon from 'react-icons/pi';
import { useCompare } from '@/context/CompareContext';
import { useCart } from '@/context/CartContext';
import { useModalCartContext } from '@/context/ModalCartContext';
import { ProductType } from '@/types/product.types';
import { resolveProductPrice, resolveProductOriginPrice } from '@/utils/product.utils';
import { advertisedPriceOf, formatNaira } from 'commerce-core';
import AdvertisedPrice from '@/components/beverage/AdvertisedPrice';
import Rate from '@/components/Other/Rate';
import { TasteTags, SameDayHint } from '@/components/Product/Card/CardExtras';
import { OPEN_CHATBOT_EVENT } from '@/components/Home1/home-engagement';
import {
  ratingOf, abvText, pricePer75cl, sameVolume, tasteList, rowHasData, purchasableOffer,
  chooseBetweenPrompt, readableLabel, subCategoryName,
} from './compare-helpers';

// ---------------------------------------------------------------------------
// Helpers (pure)
// ---------------------------------------------------------------------------

const getProductId = (p: ProductType): string => p._id || p.id || '';

const getProductHref = (product: ProductType, sizeId = advertisedPriceOf(product).sizeId): string => {
  const base = `/product/${product.slug || getProductId(product)}`;
  return sizeId ? `${base}?size=${encodeURIComponent(sizeId)}` : base;
};

const getImageUrl = (p: ProductType): string | null => {
  const first = p.images?.[0];
  if (!first) return p.primaryImage?.url || null;
  return typeof first === 'string' ? first : first.url || null;
};

const getRating = (p: ProductType): number => ratingOf(p as any);

// Total available stock across vendors, or null when the product carries no stock info.
const getStock = (p: ProductType): number | null => {
  if (Array.isArray(p.availableAt) && p.availableAt.length > 0) {
    return p.availableAt.reduce(
      (sum, v) => sum + (v.sizes || []).reduce((s, sz) => s + (sz.stock || 0), 0),
      0,
    );
  }
  if (p.availability) return p.availability.inStock ? (p.availability.totalStock || 1) : 0;
  return typeof p.quantity === 'number' ? p.quantity : null;
};

// Unknown stock (null) is treated as purchasable.
const isInStock = (p: ProductType): boolean => {
  const s = getStock(p);
  return s == null ? true : s > 0;
};

const getBadge = (p: ProductType) => {
  if (p.sale && resolveProductOriginPrice(p) && resolveProductOriginPrice(p)! > resolveProductPrice(p)) return { text: 'Sale', className: 'bg-red-500' };
  if (p.badge?.text) return { text: p.badge.text, className: 'bg-emerald-500' };
  if (p.new) return { text: 'New', className: 'bg-blue-500' };
  return null;
};

// ---------------------------------------------------------------------------
// Field definitions
// ---------------------------------------------------------------------------

type Field = {
  key: string;
  label: string;
  // Plain-text representation, used for both display and "differences only" equality.
  text: (p: ProductType) => string;
  // Optional richer cell renderer (falls back to `text`).
  render?: (p: ProductType) => React.ReactNode;
  // For "best value" highlighting: which direction wins, and how to read the number.
  better?: 'low' | 'high';
  numeric?: (p: ProductType) => number | null;
};

const ComparePage = () => {
  const {
    compareState,
    removeFromCompare,
    clearCompare,
    compareCount,
    refreshCompareData,
    isRefreshing,
    addToCompare,
    maxCompareLimit,
  } = useCompare();
  const { addToCart, updateQuantity, getCartItemId, cartState } = useCart();
  const { openModalCart } = useModalCartContext();

  const [showDiffOnly, setShowDiffOnly] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const products = compareState.compareArray;
  const rawPricesComparable = sameVolume(products as any);

  // Pull fresh price/stock on mount.
  useEffect(() => {
    refreshCompareData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shared NGN money style (commerce-core) — matches the cart and wishlist
  // pages instead of a page-local currency-symbol read.
  const formatPrice = useCallback(
    (price: number | undefined | null): string =>
      price == null || isNaN(price) ? formatNaira(0) : formatNaira(price),
    [],
  );

  // -------------------------------------------------------------------------
  // Add to cart (mirrors the product card's first-available-size resolution)
  // -------------------------------------------------------------------------
  const handleAddToCart = useCallback(
    (product: ProductType) => {
      // First vendor with a size in stock — availableAt[0] may be sold out
      // while another vendor still has the bottle.
      const pick = purchasableOffer(product.availableAt as any);
      const vendor = pick?.offer as NonNullable<ProductType['availableAt']>[number] | undefined;
      const firstAvailable = pick?.size as any;
      const sizeToUse = firstAvailable?.size || product.sizes?.[0]?.size || '';
      const vendorName = vendor?.tenant?.name || '';
      const vendorId = vendor?.tenant?._id || '';
      const sizeId = firstAvailable?._id || '';
      const subProductId = vendor?._id || '';

      const cartItemId = getCartItemId(getProductId(product), sizeToUse, vendorName, '');
      const existing = cartState.cartArray.find((i) => i.cartItemId === cartItemId);
      if (existing) {
        updateQuantity(cartItemId, (existing.quantity || 1) + 1);
      } else {
        addToCart(product, sizeToUse, '', vendorName, vendorId, undefined, sizeId, subProductId);
      }

      setAddedId(getProductId(product));
      openModalCart();
      window.setTimeout(() => setAddedId(null), 1500);
    },
    [addToCart, updateQuantity, getCartItemId, cartState.cartArray, openModalCart],
  );

  // -------------------------------------------------------------------------
  // Fields
  // -------------------------------------------------------------------------
  const fields: Field[] = useMemo(
    () => [
      {
        key: 'price',
        label: 'Price',
        // Advertised-price rule (audit 2026-12-04): the table cannot deep-link,
        // so every cell still names the bottle its price belongs to —
        // "From ₦8,200 · 20cl" when variants differ. The same offer drives the
        // plain text (so "differences only" treats a size gap as a difference)
        // and the best-price ranking, keeping chip and display in step.
        text: (p) => {
          const offer = advertisedPriceOf(p);
          if (offer.price === null) return '—';
          const amount = `${offer.currencySymbol}${offer.price.toLocaleString('en-NG')}`;
          return `${offer.isFrom ? 'From ' : ''}${amount}${offer.sizeLabel ? ` · ${offer.sizeLabel}` : ''}`;
        },
        render: (p) => (
          <AdvertisedPrice
            offer={advertisedPriceOf(p)}
            className="font-bold text-gray-900"
            originalClassName="text-sm text-gray-400 line-through"
          />
        ),
        // Raw prices only rank fairly when every bottle is the same size;
        // otherwise "Price per 75cl" below carries the best-value highlight.
        better: rawPricesComparable ? 'low' : undefined,
        numeric: (p) => advertisedPriceOf(p).price,
      },
      {
        key: 'per75cl',
        label: 'Price per 75cl',
        text: (p) => {
          const v = pricePer75cl(resolveProductPrice(p), p.volumeMl);
          return v == null ? '—' : formatPrice(v);
        },
        better: rawPricesComparable ? undefined : 'low',
        numeric: (p) => pricePer75cl(resolveProductPrice(p), p.volumeMl),
      },
      {
        key: 'discount',
        label: 'Discount',
        text: (p) => (p.discount ? `${p.discount}% OFF` : '—'),
        better: 'high',
        numeric: (p) => (p.discount ? Number(p.discount) : null),
      },
      {
        key: 'rating',
        label: 'Rating',
        text: (p) => (getRating(p) ? `${getRating(p)} (${p.reviewCount || 0})` : '—'),
        render: (p) =>
          getRating(p) ? (
            <div className="flex items-center gap-2">
              <Rate currentRate={getRating(p)} size={14} />
              <span className="text-sm text-gray-600">({p.reviewCount || 0})</span>
            </div>
          ) : (
            <span className="text-gray-400">—</span>
          ),
        better: 'high',
        numeric: (p) => getRating(p) || null,
      },
      { key: 'abv', label: 'ABV', text: (p) => abvText(p as any) },
      { key: 'volumeMl', label: 'Volume', text: (p) => (p.volumeMl ? `${p.volumeMl}ml` : '—') },
      { key: 'type', label: 'Type', text: (p) => readableLabel(p.type) || '—' },
      { key: 'category', label: 'Category', text: (p) => p.category?.name || '—' },
      { key: 'subCategory', label: 'Subcategory', text: (p) => subCategoryName(p as any) },
      { key: 'brand', label: 'Brand', text: (p) => p.brand?.name || '—' },
      { key: 'originCountry', label: 'Origin', text: (p) => p.originCountry || '—' },
      { key: 'region', label: 'Region', text: (p) => p.region || '—' },
      { key: 'producer', label: 'Producer', text: (p) => p.producer || '—' },
      {
        key: 'taste',
        label: 'Taste',
        text: (p) => tasteList(p as any),
      },
      {
        key: 'tastingNotes',
        label: 'Tasting Notes',
        text: (p) => {
          const n = p.tastingNotes;
          if (!n) return '—';
          const all = [...(n.aroma || []), ...(n.palate || []), ...(n.finish || [])];
          return all.length ? all.join(', ') : '—';
        },
      },
      {
        key: 'availability',
        label: 'Availability',
        text: (p) => (isInStock(p) ? 'In Stock' : 'Out of Stock'),
        render: (p) =>
          isInStock(p) ? (
            <span className="inline-flex items-center gap-1.5 text-green-600 font-medium">
              <span className="w-2 h-2 rounded-full bg-green-500" /> In Stock
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-red-600 font-medium">
              <span className="w-2 h-2 rounded-full bg-red-500" /> Out of Stock
            </span>
          ),
      },
      {
        key: 'description',
        label: 'Description',
        text: (p) => p.shortDescription || p.description || 'No description available.',
        render: (p) => (
          <p className="text-sm text-gray-600 line-clamp-4">
            {p.shortDescription || p.description || 'No description available.'}
          </p>
        ),
      },
    ],
    [formatPrice, rawPricesComparable],
  );

  // -------------------------------------------------------------------------
  // Best-value winners (unique min/max per numeric field)
  // -------------------------------------------------------------------------
  const bestByField = useMemo(() => {
    const map: Record<string, string> = {};
    if (products.length < 2) return map;
    fields.forEach((f) => {
      if (!f.better || !f.numeric) return;
      const vals = products
        .map((p) => ({ id: getProductId(p), v: f.numeric!(p) }))
        .filter((x) => x.v != null && !isNaN(x.v as number)) as { id: string; v: number }[];
      if (vals.length < 2) return;
      const target = f.better === 'low'
        ? Math.min(...vals.map((x) => x.v))
        : Math.max(...vals.map((x) => x.v));
      const winners = vals.filter((x) => x.v === target);
      if (winners.length === 1 && target > 0) map[f.key] = winners[0].id;
    });
    return map;
  }, [products, fields]);

  const bestChip = (key: string): string | null => {
    if (key === 'price') return 'Best price';
    if (key === 'rating') return 'Top rated';
    if (key === 'discount') return 'Biggest saving';
    if (key === 'per75cl') return 'Best value';
    return 'Best';
  };

  // -------------------------------------------------------------------------
  // Visible fields (respecting "differences only")
  // -------------------------------------------------------------------------
  const visibleFields = useMemo(() => {
    // Rows nobody has data for ("—" everywhere) are noise, not a comparison.
    // Same-size bottles: "Price per 75cl" would only repeat the price row.
    const withData = fields.filter((f) =>
      !(f.key === 'per75cl' && rawPricesComparable) && rowHasData(products.map((p) => f.text(p))));
    if (!showDiffOnly || products.length < 2) return withData;
    return withData.filter((f) => {
      const first = f.text(products[0]);
      return products.some((p) => f.text(p) !== first);
    });
  }, [fields, products, showDiffOnly, rawPricesComparable]);

  // -------------------------------------------------------------------------
  // Empty state
  // -------------------------------------------------------------------------
  if (compareCount === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="container mx-auto px-4 py-12">
          <div className="max-w-xl mx-auto text-center">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 200 }}
              className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6"
            >
              <Icon.PiScales size={48} className="text-gray-400" />
            </motion.div>
            <h1 className="text-3xl font-bold text-gray-900 mb-4">No Products to Compare</h1>
            <p className="text-gray-600 mb-8">
              Add products to your comparison list to see them side-by-side. Visit the shop to
              explore our selection of beverages.
            </p>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 px-8 py-4 bg-gray-900 text-white font-bold rounded-xl hover:bg-gray-800 transition-colors"
            >
              <Icon.PiShoppingCart size={20} />
              Start Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const gridTemplate = { gridTemplateColumns: `minmax(120px,180px) repeat(${products.length}, minmax(0,1fr))` };

  // Reusable add-to-cart button
  const CartButton = ({ product }: { product: ProductType }) => {
    const stocked = isInStock(product);
    const justAdded = addedId === getProductId(product);
    if (!stocked) {
      return (
        <button
          disabled
          className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-400 rounded-lg text-sm font-medium cursor-not-allowed"
        >
          <Icon.PiProhibit size={16} /> Out of Stock
        </button>
      );
    }
    return (
      <button
        onClick={() => handleAddToCart(product)}
        className={`mt-3 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
          justAdded ? 'bg-green-600 text-white' : 'bg-gray-900 text-white hover:bg-gray-800'
        }`}
      >
        {justAdded ? (
          <>
            <Icon.PiCheck size={16} /> Added
          </>
        ) : (
          <>
            <Icon.PiShoppingCart size={16} /> Add to Cart
          </>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="container mx-auto px-4 py-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <div className="w-11 h-11 bg-gray-900 rounded-xl flex items-center justify-center">
                <Icon.PiScales size={22} className="text-white" />
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-gray-900">Compare Products</h1>
                <p className="text-sm text-gray-500 flex items-center gap-2">
                  {compareCount} product{compareCount !== 1 ? 's' : ''} selected
                  {isRefreshing && (
                    <span className="inline-flex items-center gap-1 text-amber-600">
                      <Icon.PiArrowsClockwise size={13} className="animate-spin" /> updating…
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 md:gap-3">
              {products.length >= 2 && (
                <button
                  onClick={() => setShowDiffOnly((v) => !v)}
                  className={`flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    showDiffOnly
                      ? 'bg-amber-500 text-white hover:bg-amber-600'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Icon.PiFunnel size={16} />
                  <span className="hidden sm:inline">Differences only</span>
                  <span className="sm:hidden">Diff</span>
                </button>
              )}
              <button
                onClick={clearCompare}
                className="flex items-center gap-2 px-3 md:px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm font-medium"
              >
                <Icon.PiTrash size={16} />
                <span className="hidden sm:inline">Clear All</span>
              </button>
              <Link
                href="/shop"
                className="flex items-center gap-2 px-3 md:px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
              >
                <Icon.PiPlus size={16} />
                <span className="hidden sm:inline">Add More</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* ---------------------------------------------------------------- */}
        {/* DESKTOP: side-by-side table                                      */}
        {/* ---------------------------------------------------------------- */}
        <div className="hidden md:block bg-white rounded-2xl shadow-sm overflow-hidden">
          {/* Product headers */}
          <div className="grid border-b border-gray-200" style={gridTemplate}>
            <div className="p-4 bg-gray-50 border-r border-gray-200" />
            {products.map((product, index) => {
              const badge = getBadge(product);
              const img = getImageUrl(product);
              return (
                <motion.div
                  key={getProductId(product)}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.06 }}
                  className="relative p-4 border-r border-gray-200 last:border-r-0"
                >
                  <button
                    onClick={() => removeFromCompare(getProductId(product))}
                    aria-label={`Remove ${product.name}`}
                    className="absolute top-3 right-3 z-10 w-7 h-7 bg-gray-100 text-gray-500 rounded-full flex items-center justify-center hover:bg-red-100 hover:text-red-600 transition-colors"
                  >
                    <Icon.PiX size={14} />
                  </button>

                  <div className="relative aspect-square rounded-xl overflow-hidden bg-white border border-gray-100 mb-4">
                    {img ? (
                      <Image
                        src={img}
                        alt={product.name}
                        fill
                        className="object-contain p-2"
                        sizes="(max-width: 768px) 100vw, 25vw"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Icon.PiImage size={40} className="text-gray-400" />
                      </div>
                    )}
                    {badge && (
                      <div className={`absolute top-2 left-2 px-2 py-1 ${badge.className} text-white text-xs font-bold rounded-lg`}>
                        {badge.text}
                      </div>
                    )}
                  </div>

                  <Link href={getProductHref(product)}>
                    <h3 className="font-bold text-gray-900 mb-1 line-clamp-2 hover:text-amber-600 transition-colors">
                      {product.name}
                    </h3>
                  </Link>
                  {product.brand?.name && (
                    <p className="text-sm text-gray-500">{product.brand.name}</p>
                  )}
                  <TasteTags flavorProfile={(product as any).flavorProfile} className="mt-2" />
                  <CartButton product={product} />
                  <SameDayHint inStock={isInStock(product)} className="mt-2" />
                </motion.div>
              );
            })}
          </div>

          {/* Attribute rows */}
          {visibleFields.map((field, i) => (
            <div
              key={field.key}
              className={`grid border-b border-gray-100 last:border-b-0 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}
              style={gridTemplate}
            >
              <div className="p-4 font-medium text-gray-700 bg-gray-50 border-r border-gray-200 flex items-center text-sm">
                {field.label}
              </div>
              {products.map((product) => {
                const isBest = bestByField[field.key] === getProductId(product);
                return (
                  <div
                    key={`${getProductId(product)}-${field.key}`}
                    className={`p-4 border-r border-gray-100 last:border-r-0 flex items-center text-sm relative ${
                      isBest ? 'ring-2 ring-inset ring-green-400/60 bg-green-50/50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      {field.render ? field.render(product) : field.text(product)}
                      {isBest && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-green-100 text-green-700 text-[11px] font-semibold rounded">
                          <Icon.PiCheckCircle size={12} /> {bestChip(field.key)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {showDiffOnly && visibleFields.length === 0 && (
            <div className="p-8 text-center text-gray-500 text-sm">
              These products share the same values across all attributes.
            </div>
          )}
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* MOBILE: side-by-side columns, swipe sideways for 3–4 products    */}
        {/* ---------------------------------------------------------------- */}
        <div className="md:hidden -mx-4 overflow-x-auto px-4 pb-2" aria-label="Comparison table, swipe sideways for more">
          <div
            className="grid rounded-2xl bg-white shadow-sm"
            style={{ gridTemplateColumns: `repeat(${products.length}, minmax(150px, 1fr))` }}
          >
            {products.map((product) => {
              const badge = getBadge(product);
              const img = getImageUrl(product);
              return (
                <div key={getProductId(product)} className="relative border-r border-gray-100 p-3 last:border-r-0">
                  <button
                    onClick={() => removeFromCompare(getProductId(product))}
                    aria-label={`Remove ${product.name}`}
                    className="absolute right-1 top-1 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-500 shadow-sm"
                  >
                    <Icon.PiX size={14} />
                  </button>
                  <div className="relative mb-2 aspect-square overflow-hidden rounded-xl border border-gray-100 bg-white">
                    {img ? (
                      <Image src={img} alt={product.name} fill className="object-contain p-2" sizes="45vw" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Icon.PiImage size={28} className="text-gray-400" />
                      </div>
                    )}
                    {badge && (
                      <div className={`absolute left-1 top-1 rounded px-1.5 py-0.5 ${badge.className} text-[10px] font-bold text-white`}>
                        {badge.text}
                      </div>
                    )}
                  </div>
                  <Link href={getProductHref(product)}>
                    <h3 className="line-clamp-2 text-sm font-bold text-gray-900">{product.name}</h3>
                  </Link>
                  {/* Advertised price (audit 2026-12-04): the mobile card also
                      names the bottle its price belongs to. */}
                  <div className="mt-1">
                    <AdvertisedPrice
                      offer={advertisedPriceOf(product)}
                      className="text-base font-bold text-gray-900"
                      originalClassName="text-xs text-gray-400 line-through"
                    />
                  </div>
                  <TasteTags flavorProfile={(product as any).flavorProfile} className="mt-1.5" />
                  <CartButton product={product} />
                  <SameDayHint inStock={isInStock(product)} className="mt-2" />
                </div>
              );
            })}

            {visibleFields.map((field) => (
              <React.Fragment key={field.key}>
                <div className="col-span-full border-t border-gray-100 bg-gray-50 px-3 py-1.5">
                  {/* Sticky so the row name stays readable while swiping sideways */}
                  <span className="sticky left-3 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    {field.label}
                  </span>
                </div>
                {products.map((product) => {
                  const isBest = bestByField[field.key] === getProductId(product);
                  return (
                    <div
                      key={`${getProductId(product)}-${field.key}`}
                      className={`flex flex-wrap items-center gap-1.5 border-r border-gray-100 px-3 py-2.5 text-sm text-gray-900 last:border-r-0 ${isBest ? 'bg-green-50/70' : ''}`}
                    >
                      {field.render ? field.render(product) : field.text(product)}
                      {isBest && (
                        <span className="inline-flex items-center gap-1 rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-semibold text-green-700">
                          <Icon.PiCheckCircle size={11} /> {bestChip(field.key)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
          {showDiffOnly && visibleFields.length === 0 && (
            <p className="p-6 text-center text-sm text-gray-500">These products share the same values across all attributes.</p>
          )}
        </div>

        {/* Ask AI to choose — opens the existing assistant with a draft (not sent) */}
        {products.length >= 2 && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-red-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-gray-900">Still not sure which to pick?</p>
              <p className="text-sm text-gray-600">Ask our AI assistant to weigh these bottles up for your taste, budget or occasion.</p>
            </div>
            <button
              type="button"
              onClick={() => document.dispatchEvent(new CustomEvent(OPEN_CHATBOT_EVENT, {
                detail: { text: chooseBetweenPrompt(products.map((p) => p.name || '')) },
              }))}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-br from-red-700 to-red-900 px-5 text-sm font-semibold text-white hover:from-red-800"
            >
              <Icon.PiChatCircleDots size={18} aria-hidden="true" /> Ask AI which to pick
            </button>
          </div>
        )}

        {compareCount < maxCompareLimit && products[0] && (
          <SimilarToCompare
            productId={getProductId(products[0])}
            excludeIds={products.map(getProductId)}
            onAdd={(item) => addToCompare(item)}
          />
        )}

        {/* Add-more hint when only one product */}
        {compareCount < 2 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 p-6 bg-amber-50 border border-amber-200 rounded-2xl"
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Icon.PiInfo size={24} className="text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1">Add More Products to Compare</h3>
                <p className="text-gray-600 mb-4">
                  Add at least one more product to unlock side-by-side comparison and best-value
                  highlights. We recommend comparing 2–4 products.
                </p>
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-amber-500 text-white font-bold rounded-xl hover:bg-amber-600 transition-colors"
                >
                  <Icon.PiPlus size={18} />
                  Add Products to Compare
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// "Compare with similar" — related bottles for the first compared product,
// each addable to the comparison in one tap. While the fetch resolves it
// renders card-shaped skeletons (ProductCardSkeleton's visual language) so the
// section never pops in or out; a failed fetch gets a short retry affordance
// instead of silently vanishing.
function SimilarToCompare({ productId, excludeIds, onAdd }: {
  productId: string;
  excludeIds: string[];
  onAdd: (item: ProductType) => { success: boolean; message: string };
}) {
  const [items, setItems] = useState<ProductType[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const loadRelated = useCallback(() => {
    if (!productId) return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
    fetch(`${API_URL}/api/products/${productId}/related?limit=8`, { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        const list = d?.data?.products?.products ?? d?.data?.products;
        setItems(Array.isArray(list) ? list : []);
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [productId]);

  useEffect(() => loadRelated(), [loadRelated]);

  const shown = items.filter((p) => !excludeIds.includes(getProductId(p))).slice(0, 4);

  if (loading) {
    return (
      <section aria-label="Loading similar bottles" className="mt-8">
        <div className="mb-3 h-6 w-56 rounded bg-gray-100 motion-safe:animate-pulse" />
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="rounded-2xl bg-white p-3 shadow-sm motion-safe:animate-pulse" aria-hidden="true">
              <div className="mb-2 aspect-square rounded-xl bg-gray-100" />
              <div className="mb-2 h-4 w-3/4 rounded bg-gray-200" />
              <div className="mb-3 h-4 w-1/2 rounded bg-gray-100" />
              <div className="h-10 w-full rounded-lg bg-gray-100" />
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (failed) {
    return (
      <section aria-label="Similar bottles" className="mt-8 rounded-2xl border border-gray-200 bg-white p-5">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-gray-900">Similar bottles didn&apos;t load</p>
            <p className="text-sm text-gray-600">Check your connection and try again — or keep comparing what you have.</p>
          </div>
          <button
            type="button"
            onClick={loadRelated}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800"
          >
            Try Again
          </button>
        </div>
      </section>
    );
  }

  if (!shown.length) return null;
  return (
    <section aria-labelledby="compare-similar" className="mt-8">
      <h2 id="compare-similar" className="mb-3 text-lg font-bold text-gray-900">Compare with similar bottles</h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {shown.map((p) => {
          const img = getImageUrl(p);
          // These cards CAN deep-link: the related payload carries per-size
          // platform pricing, so `advertisedPriceOf` resolves the advertised
          // bottle here and the link preselects it (?size=) on the product page.
          const offer = advertisedPriceOf(p);
          const href = getProductHref(p, offer.sizeId);
          return (
            <li key={getProductId(p)} className="flex flex-col rounded-2xl bg-white p-3 shadow-sm">
              <Link href={href} className="block">
                <div className="relative mb-2 aspect-square overflow-hidden rounded-xl border border-gray-100 bg-white">
                  {img && <Image src={img} alt={p.name} fill className="object-contain p-2" sizes="(max-width: 768px) 45vw, 20vw" />}
                </div>
                <p className="line-clamp-2 text-sm font-semibold text-gray-900">{p.name}</p>
              </Link>
              <div className="mt-auto pt-1">
                <AdvertisedPrice
                  offer={offer}
                  className="text-sm font-bold text-gray-900"
                  originalClassName="text-[11px] text-gray-400 line-through"
                />
              </div>
              <button
                type="button"
                onClick={() => onAdd({ ...p, id: getProductId(p) } as ProductType)}
                className="mt-2 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-800 hover:bg-gray-50"
              >
                <Icon.PiScales size={16} aria-hidden="true" /> Add to compare
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default ComparePage;
