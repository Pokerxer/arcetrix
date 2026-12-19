'use client';

import { AddToProcurement } from "@/components/Procurement/ProcurementActions";
import PurchaseControls from './PurchaseControls';
import TrustStrip from './TrustStrip';
import ShoppingBenefits from './ShoppingBenefits';
import ProductDescriptionAudio from './ProductDescriptionAudio';
import SellerChoices from './SellerChoices';
import SizeChoices from './SizeChoices';
import DeliveryEstimate from '@/components/Checkout/DeliveryEstimate';
import { resolveVariantGallery } from './variant-gallery';
import type {VendorSize} from './detail-types';
import {purchaseLimits,clampPurchaseQuantity,RETAIL_MAX_ORDER} from './purchase-quantity';
import { resolveSellerChoice } from '@/utils/representativeOffer';
import { resolveCatalogueHref } from '@/lib/catalogueLinks';
import { useOfferImpression } from '@/components/Merchandising/useOfferImpression';
import { cardAdvertisedPrice, fireSponsoredClick, useMerchandising, type MerchandisingProduct } from '@/components/Merchandising/useMerchandising';
import SponsoredBadge from '@/components/Merchandising/SponsoredBadge';
import { purchasableOffers } from '@/components/Merchandising/offers';
import { GiftOffer, PremiumOffer, SizeUpgrade } from '@/components/Merchandising/ProductOffers';
import { gtagEvent } from '@/lib/gtag';
import { resolveOfferVolume } from '@/utils/offerVolume';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Image from '@/components/UI/OptimizedImage';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Thumbs, Zoom, Pagination } from 'swiper/modules';
import type { Swiper as SwiperType } from 'swiper';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/thumbs';
import 'swiper/css/zoom';
import 'swiper/css/pagination';

import { useCart } from '@/context/CartContext';
import { useModalCartContext } from '@/context/ModalCartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useModalWishlistContext } from '@/context/ModalWishlistContext';
import { useCompare } from '@/context/CompareContext';
import { useModalCompareContext } from '@/context/ModalCompareContext';
import Rate from '@/components/Other/Rate';
import ProductSpecifications from './ProductSpecifications';
import ShareButton from './ShareButton';
import OrderWhatsAppButton from './OrderWhatsAppButton';
import ProductReviews from '@/components/Product/ProductReviews';
import RelatedProducts from './RelatedProducts';
import BoughtTogether from './BoughtTogether';
import PackPricingCard from '@/components/Product/PackPricingCard';
import { useMarket } from '@/context/MarketContext';
import { ProductType } from '@/types/product.types';
import { pickDefaultSizeFrom, resolvePackPricing } from 'commerce-core';
import * as Icon from 'react-icons/pi';

/** snake_case type → readable label, e.g. "single_malt_scotch" → "Single Malt Scotch". */
function formatType(type?: string): string {
  if (!type) return '';
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Keyword-rich product H1 (SEO "3 Kings" — King 2). Appends the beverage type
 * to the name when it isn't already present, so "Glenfiddich 40 Year Old"
 * becomes "Glenfiddich 40 Year Old Single Malt Scotch".
 */
function buildProductHeading(p: any): string {
  if (p?.seoH1) return p.seoH1;
  const name = p?.name || '';
  const typeLabel = formatType(p?.type);
  if (!typeLabel) return name;
  return new RegExp(`\\b${typeLabel}\\b`, 'i').test(name)
    ? name
    : `${name} ${typeLabel}`;
}

/**
 * Keyword-bearing opening sentence (SEO "3 Kings" — King 3). Falls back to a
 * purchase-intent sentence when the product has no shortDescription.
 */
function buildProductIntro(p: any): string {
  if (p?.shortDescription) return p.shortDescription;
  const name = p?.name || 'this drink';
  const brand = p?.brand?.name ? ` by ${p.brand.name}` : '';
  const typeLabel = formatType(p?.type);
  const type = typeLabel ? ` ${typeLabel}` : '';
  return `Buy ${name}${brand}${type} online in Nigeria — fast delivery across Lagos, Abuja & nationwide on DrinksHarbour.`;
}

interface ProductDetailProps {
  productData: any;
  relatedProducts?: ProductType[];
  purchaseBlocked?: boolean;
  marketplaceOffers?: boolean;
  /** Deep-link pick: seller is optional — "?size=<id>" alone preselects the
   *  bottle on the representative seller (audit 2026-12-04). Works on every
   *  surface the PDP renders on — search rows and cards deep-link "?size=" on
   *  tenant storefronts too (audit item 5 leftover, 2026-12-05);
   *  marketplaceOffers keeps gating only the marketplace-only merchandising
   *  blocks (seller pill, size upgrade, premium/gift offers). */
  preferredOffer?: { seller: string; size: string };
}

interface ToastState {
  show: boolean;
  message: string;
  type: 'success' | 'error';
}

const ProductDetail: React.FC<ProductDetailProps> = ({ productData, relatedProducts = [], purchaseBlocked = false, marketplaceOffers = false, preferredOffer }) => {
  const router = useRouter();
  
  const [thumbsSwiper, setThumbsSwiper] = useState<SwiperType | null>(null);
  const [activeSize, setActiveSize] = useState<string>('');
  const explicitSeller = React.useRef(false);
  const [activeVendor, setActiveVendor] = useState<string | null>(null);
  const [storedQuantity, setLocalQuantity] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<string>('description');
  const [showImageModal, setShowImageModal] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'success' });
  const [isAddingToCart, setIsAddingToCart] = useState(false);

  const { addToCart } = useCart();
  const { formatPrice: marketFormat } = useMarket();
  const { openModalCart } = useModalCartContext();
  const { addToWishlist, removeFromWishlist, wishlistState } = useWishlist();
  const { openModalWishlist } = useModalWishlistContext();
  const { addToCompare, removeFromCompare, isInCompare } = useCompare();
  const { openModalCompare } = useModalCompareContext();

  const productId = productData?._id || productData?.id || '';
  const isProductInCompare = isInCompare(productId);

  // Premium upsell data for the "Step Up Your Pick" rail (hides itself when empty).
  const { data: merch } = useMerchandising(productData?._id, 'pdp');

  // Sponsored disclosure (Task 10): RelatedProducts → ProductCard has no safe
  // badge slot (its internal badge ranking suppresses product badges during
  // sales, so the mandatory chip would not be guaranteed visible). Sponsored
  // up-sell items are therefore pulled OUT of the rail and rendered as a small
  // disclosed list directly above it — the least invasive wiring that keeps
  // the chip always visible; organic items fill the rail unchanged.
  const upSellItems = (merch?.upSells ?? []) as MerchandisingProduct[];
  const sponsoredUpSells = upSellItems.filter((p) => p.source === 'sponsored');
  const organicUpSells = upSellItems.filter(
    (p) => p.source !== 'sponsored'
  ) as unknown as ProductType[];

  const vendors = useMemo(() => productData?.availableAt || [], [productData]);

  // The ?size= deep link preselects on EVERY surface the PDP renders on, not
  // just the marketplace: search rows deep-link "?size=" from tenant storefronts
  // too, and the size-selection code path is shared (audit item 5 leftover,
  // 2026-12-05). An empty `seller` means "no seller preference" (size-only
  // deep link); on a tenant storefront the only seller is the tenant, so the
  // size match alone resolves. The linked offer is looked up inside
  // purchasableOffers — tenant-scoped payloads by construction, so no
  // cross-tenant offer can leak in here.
  const linkedOffer = useMemo(() => preferredOffer
    ? purchasableOffers(productData).find(offer =>
        // An empty `seller` means "no seller preference" (size-only deep link).
        (!preferredOffer.seller || offer.seller._id === preferredOffer.seller) &&
        offer.size._id === preferredOffer.size)
    : undefined, [productData, preferredOffer]);
  const selectedVendor = useMemo(() => resolveSellerChoice<(typeof vendors)[number]>(
    vendors, explicitSeller.current ? activeVendor : null, linkedOffer?.seller._id || productData.shoppingOffer?.subProductId,
  ), [vendors, activeVendor, linkedOffer, productData.shoppingOffer]);

  const vendorSizes: VendorSize[] = useMemo(() => {
    if (!selectedVendor) return [];
    return selectedVendor.sizes.map((s: any) => ({
      _id: s._id,
      size: s.size,
      displayName: s.displayName || s.size,
      colorName: s.colorName,
      optionName: s.optionName,
      image: s.image,
      imageScope: s.imageScope,
      stock: s.availableStock ?? s.stock,
      availableStock: s.availableStock,
      inStock: s.inStock,
      availability: s.availability,
      price: s.pricing?.websitePrice || 0,
      originalPrice: s.pricing?.originalWebsitePrice || s.pricing?.websitePrice || 0,
      displayPrice: s.pricing?.displayPrice || `${s.pricing?.currencySymbol || '₦'}${s.pricing?.websitePrice || 0}`,
      currencySymbol: s.pricing?.currencySymbol || '₦',
      currency: s.pricing?.currency || 'NGN',
      discount: s.discount,
      volumeMl: resolveOfferVolume(s),
      // The standard-default flag — read by pickDefaultSizeFrom when no
      // deep-linked size applies (audit 2026-12-04).
      isDefault: !!s.isDefault,
      minOrderQuantity: s.minOrderQuantity || 1,
      maxOrderQuantity: s.maxOrderQuantity,
      packUnitPrice: s.pricing?.packUnitPrice ?? null,
      packThreshold: s.pricing?.packThreshold ?? null,
      packSavingsPct: s.pricing?.packSavingsPct ?? null,
      packPlatformCostPrice: s.pricing?.packPlatformCostPrice ?? null,
    }));
  }, [selectedVendor]);

  // The default variant is computed during render — NOT in a useEffect — so the
  // server-rendered HTML matches what the browser shows after hydration. When
  // this lived in an effect, SSR had no selected size and fell back to
  // priceRange.min (the cheapest variant, frequently out of stock), so crawlers
  // and Merchant Center read a different price/availability than real users saw.
  const defaultSize = useMemo(
    () => (vendorSizes.find(s => s._id === productData.shoppingOffer?.sizeId && purchaseLimits(s).canBuy) ?? pickDefaultSizeFrom(vendorSizes.filter(s => purchaseLimits(s).canBuy)))?._id ?? '',
    [vendorSizes, productData.shoppingOffer],
  );

  // Only shopper interactions write activeSize. Resolve links and defaults
  // from the current offers so hydration and refresh preserve their precedence.
  const selectedSizeData = useMemo(() => {
    if (!vendorSizes.length) return null;
    return (
      vendorSizes.find((s) => s._id === activeSize) ??
      (!explicitSeller.current ? vendorSizes.find(s => s._id === linkedOffer?.size._id) : undefined) ??
      vendorSizes.find((s) => s._id === defaultSize) ??
      null
    );
  }, [activeSize, defaultSize, linkedOffer, vendorSizes]);

  const effectiveSize = selectedSizeData?.size ?? '';
  // The product's primary image is the main photo until the shopper picks a
  // size (or arrives on a link to one); only then does a variant photo lead.
  const chosenVariant = activeSize || (!explicitSeller.current && linkedOffer) ? selectedSizeData : null;
  const images = resolveVariantGallery(
    chosenVariant,
    vendorSizes,
    selectedVendor?.imagesOverride || [],
    productData?.images || [],
    productData?.primaryImage
  );
  const galleryKey = images.map(image => image.url).join('|');
  useEffect(() => {
    setActiveImageIndex(0);
  }, [galleryKey]);
  const limits = purchaseLimits(selectedSizeData);
  const localQuantity = clampPurchaseQuantity(storedQuantity, limits);

  const displayPrice = (() => {
    const basePrice = selectedSizeData?.price ?? productData?.priceRange?.min ?? 0;
    const origPrice = selectedSizeData?.originalPrice ?? basePrice;
    // If server already computed a discount, use base price as-is
    if (origPrice > basePrice && basePrice > 0) return basePrice;
    // Client-side fallback: compute from raw sale fields on the selected vendor
    const vendor = selectedVendor as any;
    if (vendor?.isOnSale && vendor?.saleDiscountValue > 0 && basePrice > 0) {
      const now = new Date();
      const saleStart = vendor.saleStartDate ? new Date(vendor.saleStartDate) : null;
      const saleEnd = vendor.saleEndDate ? new Date(vendor.saleEndDate) : null;
      const clientSaleActive = (!saleStart || now >= saleStart) && (!saleEnd || now <= saleEnd);
      if (clientSaleActive) {
        const saleType = vendor.saleType || 'percentage';
        const computed = saleType === 'fixed'
          ? Math.max(0, basePrice - vendor.saleDiscountValue)
          : parseFloat((basePrice * (1 - vendor.saleDiscountValue / 100)).toFixed(2));
        if (computed < basePrice) return computed;
      }
    }
    return basePrice;
  })();

  const displayOriginalPrice = (() => {
    const basePrice = selectedSizeData?.price ?? productData?.priceRange?.min ?? 0;
    const origPrice = selectedSizeData?.originalPrice ?? basePrice;
    if (origPrice > basePrice && basePrice > 0) return origPrice;
    // If client-side computed a lower price, original = base
    if (displayPrice < basePrice) return basePrice;
    return displayPrice;
  })();

  const selectedVolumeMl = resolveOfferVolume(selectedSizeData, productData.volumeMl);

  const showDetailDiscount = displayOriginalPrice > displayPrice && displayPrice > 0;
  const displayCurrencySymbol = selectedSizeData?.currencySymbol || productData?.priceRange?.currencySymbol || '₦';
  // ISO currency of the prices below. In Nigeria `money` returns `legacy(n)` unchanged;
  // in another market it converts from this currency with the live display rates.
  const displayCurrency = selectedSizeData?.currency || productData?.priceRange?.currency || 'NGN';
  const money = (n: number, legacy: (v: number) => string) => marketFormat(n, legacy, displayCurrency);
  const twoDecimals = (v: number) => `${displayCurrencySymbol}${v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  const whole = (v: number) => `${displayCurrencySymbol}${v.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

  // ── Pack pricing (quantity-triggered) ──────────────────────────────────────
  // Rules (sale precedence, and hiding packs the stock can't fulfil) live in
  // commerce-core's pack-pricing module so the quickview modal and the cart agree with this page.
  const packPricing = resolvePackPricing({
    packUnitPrice: selectedSizeData?.packUnitPrice,
    packThreshold: selectedSizeData?.packThreshold,
    packSavingsPct: selectedSizeData?.packSavingsPct,
    unitPrice: displayPrice,
    quantity: localQuantity,
    stock: selectedSizeData?.stock,
    maxOrderQuantity: selectedSizeData?.maxOrderQuantity,
    onSale: showDetailDiscount,
  });
  const {
    hasPackPricing,
    packRateActive,
    effectiveUnitPrice,
    effectiveTotal,
    thresholdRemaining: packThresholdRemaining,
  } = packPricing;
  const packImpressionRef = useOfferImpression<HTMLDivElement>('pack_upgrade',
    marketplaceOffers && hasPackPricing && !purchaseBlocked ? selectedSizeData?._id : undefined);

  const discountPercentage = useMemo(() => {
    if (selectedSizeData?.discount?.percentage) {
      return selectedSizeData.discount.percentage;
    }
    if (showDetailDiscount && displayOriginalPrice > 0) {
      return Math.round(((displayOriginalPrice - displayPrice) / displayOriginalPrice) * 100);
    }
    return 0;
  }, [selectedSizeData, displayOriginalPrice, displayPrice, showDetailDiscount]);

  const inStock = limits.canBuy;
  const isLowStock = (selectedSizeData?.stock ?? 0) > 0 && (selectedSizeData?.stock ?? 0) <= 5;
  // Stock status surfaced in the primary purchase block (audit item 6) —
  // previously it only lived in the product-meta card far below.
  const stockLabel = !inStock ? 'Out of stock' : isLowStock ? `Only ${selectedSizeData?.stock} left` : 'In stock';
  const hasDiscount = showDetailDiscount;
  const isFixedDiscount = selectedSizeData?.discount?.type === 'fixed';

  useEffect(() => {
    if (toast.show) {
      const timer = setTimeout(() => setToast({ ...toast, show: false }), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    setLocalQuantity(previous => clampPurchaseQuantity(previous, purchaseLimits(selectedSizeData)));
  }, [selectedSizeData]);

  /** Audit item 11 — the trust strip's verified-reviews line opens the reviews
   *  tab and brings it into view instead of duplicating the reviews section. */
  const viewReviews = useCallback(() => {
    setActiveTab('reviews');
    document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleQuantityChange = useCallback((change: number) => {
    if (purchaseBlocked) return;
    setLocalQuantity(previous => clampPurchaseQuantity(previous + change, purchaseLimits(selectedSizeData)));
  }, [selectedSizeData, purchaseBlocked]);

  const handleSetQuantityToPack = useCallback(() => {
    if (!packPricing.packThreshold || purchaseBlocked) return;
    const bounds = purchaseLimits(selectedSizeData);
    if (!bounds.canBuy || packPricing.packThreshold > bounds.max) return;
    setLocalQuantity(clampPurchaseQuantity(packPricing.packThreshold, bounds));
    if (marketplaceOffers) gtagEvent('merchandising_select', { source: 'pack_upgrade', offer_id: selectedSizeData?._id });
  }, [packPricing.packThreshold, selectedSizeData, purchaseBlocked, marketplaceOffers]);

  const handleAddToCart = useCallback(async (gift = false) => {
    if (!productData || !selectedSizeData || !selectedVendor) {
      setToast({ show: true, message: 'Please select a size and vendor', type: 'error' });
      return;
    }
    if (purchaseBlocked || !inStock || localQuantity < limits.min || localQuantity > limits.max) {
      setToast({ show: true, message: purchaseBlocked ? 'Please refresh seller availability before ordering.' : 'This quantity is unavailable. Choose another size or seller.', type: 'error' });
      return;
    }

    setIsAddingToCart(true);
    
    try {
      await addToCart(productData, effectiveSize, selectedSizeData?.colorName || '', selectedVendor.tenant.name, selectedVendor.tenant._id, localQuantity, selectedSizeData?._id, selectedVendor._id, selectedSizeData?.displayName || selectedSizeData?.optionName || undefined, selectedSizeData?.currency);
      if (gift) {
        gtagEvent('merchandising_select', { source: 'gift' });
        router.push('/cart?gift=1');
      } else {
        // Task 12: the opened mini-cart is the success feedback — toasts are
        // kept for errors only, so the modal never fights a duplicate toast.
        openModalCart();
      }
    } catch (error) {
      setToast({ show: true, message: 'Failed to add to cart', type: 'error' });
    } finally {
      setIsAddingToCart(false);
    }
  }, [productData, selectedSizeData, selectedVendor, effectiveSize, localQuantity, addToCart, openModalCart, inStock, purchaseBlocked, limits.min, limits.max, router]);

  const handleAddToWishlist = useCallback(() => {
    if (!productData) return;
    const isActive = wishlistState.wishlistArray.some((item: any) => item.id === productData._id);
    if (isActive) {
      removeFromWishlist(productData._id);
      setToast({ show: true, message: 'Removed from wishlist', type: 'success' });
    } else {
      addToWishlist(productData);
      setToast({ show: true, message: 'Added to wishlist!', type: 'success' });
    }
    openModalWishlist();
  }, [productData, wishlistState, removeFromWishlist, addToWishlist, openModalWishlist]);

  const handleAddToCompare = useCallback(() => {
    if (!productData) return;
    
    const isActive = isInCompare(productId);
    
    if (isActive) {
      removeFromCompare(productId);
      setToast({ show: true, message: 'Removed from compare', type: 'success' });
      openModalCompare();
    } else {
      const result = addToCompare(productData);
      if (result.success) {
        setToast({ show: true, message: 'Added to compare!', type: 'success' });
        openModalCompare();
      } else {
        setToast({ show: true, message: result.message, type: 'error' });
        openModalCompare();
      }
    }
  }, [productData, productId, isInCompare, removeFromCompare, addToCompare, openModalCompare]);

  const renderToast = () => {
    if (!toast.show) return null;
    return (
      <div className={`fixed bottom-4 right-4 z-50 px-6 py-3 rounded-lg shadow-lg transition-all transform translate-y-0 ${
        toast.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
      }`}>
        <div className="flex items-center gap-2">
          {toast.type === 'success' ? <Icon.PiCheckCircle size={20} /> : <Icon.PiWarningCircle size={20} />}
          <span>{toast.message}</span>
        </div>
      </div>
    );
  };

  if (!productData) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center">
          <Icon.PiWarningCircle size={48} className="mx-auto text-gray-400 mb-4" />
          <p className="text-gray-600">Product not found</p>
        </div>
      </div>
    );
  }

  const hasMultipleImages = images.length > 1;

  // Safe canonical share URL — only when hostname matches (stripped www)
  // so tenant subdomains keep their own storefront context.
  const shareUrl = (() => {
    const canonical = productData?.canonicalUrl;
    if (!canonical) return undefined;
    try {
      const canonicalHost = new URL(canonical).hostname.replace(/^www\./, '');
      const currentHost = window.location.hostname.replace(/^www\./, '');
      return canonicalHost === currentHost ? canonical : undefined;
    } catch {
      return undefined;
    }
  })();

  return (
    <div className="product-detail bg-white">
      {renderToast()}
      
      {/* Main Product Section */}
      <section className="py-8 lg:py-12">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">
            
            {/* Left: Image Gallery */}
            <div className="product-gallery">
              <div className="sticky top-24">
                <div className="relative aspect-square rounded-2xl overflow-hidden bg-gray-100 mb-4 group">
                  {images.length > 0 ? (
                    <Swiper
                      key={galleryKey}
                      modules={[Navigation, Thumbs, Zoom]}
                      thumbs={{ swiper: thumbsSwiper && !thumbsSwiper.destroyed ? thumbsSwiper : null }}
                      zoom={true}
                      navigation
                      onSlideChange={(swiper) => setActiveImageIndex(swiper.activeIndex)}
                      className="w-full h-full"
                    >
                      {images.map((img: any, index: number) => (
                        <SwiperSlide key={index}>
                          <div className="swiper-zoom-container w-full h-full">
                            <Image
                              src={img.url}
                              alt={img.alt || `${productData.name} ${index + 1}`}
                              fill
                              className="object-cover cursor-zoom-in"
                              sizes="(max-width: 1023px) calc(100vw - 32px), (max-width: 1535px) calc(50vw - 48px), 720px"
                              preload={index === 0}
                            />
                          </div>
                        </SwiperSlide>
                      ))}
                    </Swiper>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gray-200">
                      <Icon.PiImage size={64} className="text-gray-400" />
                    </div>
                  )}

                    {/* Badges */}
                  <div className="absolute top-4 left-4 flex flex-col gap-2 z-10">
                    {showDetailDiscount && (
                      <div className={`px-3 py-1.5 text-white text-sm font-bold rounded-full flex items-center gap-1 ${
                        selectedSizeData?.discount?.type === 'flash_sale'
                          ? 'bg-gradient-to-r from-orange-500 to-red-500 animate-pulse'
                          : isFixedDiscount
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                            : 'bg-red-500'
                      }`}>
                        {selectedSizeData?.discount?.type === 'flash_sale' && <Icon.PiLightningFill size={12} />}
                        {isFixedDiscount
                          ? `${money(selectedSizeData?.discount?.value ?? (displayOriginalPrice - displayPrice), (v) => `₦${v.toLocaleString()}`)} OFF`
                          : `-${discountPercentage}% OFF`}
                      </div>
                    )}
                    {productData.badge && productData.badge.name && (
                      <div 
                        className="px-3 py-1.5 text-white text-sm font-bold rounded-full"
                        style={{ backgroundColor: productData.badge.color || '#10B981' }}
                      >
                        {productData.badge.name}
                      </div>
                    )}
                  </div>

                  {/* Zoom Button */}
                  <button
                    onClick={() => setShowImageModal(true)}
                    className="absolute bottom-4 right-4 w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  >
                    <Icon.PiMagnifyingGlassPlus size={20} />
                  </button>
                </div>

                {/* Thumbnail Gallery */}
                {hasMultipleImages && (
                  <Swiper
                    key={galleryKey}
                    onSwiper={setThumbsSwiper}
                    spaceBetween={10}
                    slidesPerView={4}
                    watchSlidesProgress
                    modules={[Thumbs]}
                    className="thumbs-swiper"
                  >
                    {images.map((img: any, index: number) => (
                      <SwiperSlide key={index}>
                        <div className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${
                          activeImageIndex === index ? 'border-black' : 'border-transparent hover:border-gray-300'
                        }`}>
                          <Image
                            src={img.url}
                            alt={img.alt || `Thumbnail ${index + 1}`}
                            fill
                            className="object-cover"
                            sizes="100px"
                          />
                        </div>
                      </SwiperSlide>
                    ))}
                  </Swiper>
                )}
              </div>
            </div>

            {/* Right: Product Info */}
            <div className="product-info space-y-6">
              {/* Brand & Title */}
              <div>
                {productData.brand?.name &&
                  (productData.brand?.slug ? (
                    <Link
                      href={resolveCatalogueHref(`/brands/${productData.brand.slug}`)}
                      className="mb-2 inline-block text-sm font-semibold uppercase tracking-wide text-gray-500 transition-colors hover:text-gray-900 hover:underline"
                    >
                      {productData.brand.name}
                    </Link>
                  ) : (
                    <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">
                      {productData.brand.name}
                    </p>
                  ))}
                <h1 className="text-3xl md:text-4xl font-bold text-gray-900 leading-tight">
                  {buildProductHeading(productData)}
                </h1>
              </div>

              {/* Rating & SKU */}
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <Rate currentRate={productData.averageRating || 0} size={16} />
                  <span className="text-sm text-gray-600">
                    {productData.averageRating?.toFixed(1) || '0.0'} 
                    <span className="text-gray-400 ml-1">({productData.reviewCount || 0} reviews)</span>
                  </span>
                </div>
                {productData.sku && (
                  <span className="text-sm text-gray-400">| SKU: {productData.sku}</span>
                )}
              </div>

              {/* Price */}
              <div className="flex flex-wrap items-baseline gap-3 py-4 border-y border-gray-100">
                {packRateActive ? (
                  <>
                    <span className="text-4xl font-bold text-amber-600">
                      {money(effectiveUnitPrice, whole)}
                    </span>
                    <span className="text-xl text-gray-400 line-through">
                      {money(displayPrice, whole)}
                    </span>
                    <span className="px-2.5 py-1 bg-amber-100 text-amber-700 text-sm font-bold rounded-full flex items-center gap-1">
                      <Icon.PiArchive size={12} />
                      Pack rate · Save {packPricing.packSavingsPct ?? 0}%
                    </span>
                  </>
                ) : showDetailDiscount ? (
                  <>
                    <span className="text-4xl font-bold text-red-600">
                      {money(displayPrice, twoDecimals)}
                    </span>
                    <span className="text-xl text-gray-400 line-through">
                      {money(displayOriginalPrice, twoDecimals)}
                    </span>
                    <span className="px-2 py-1 bg-green-100 text-green-700 text-sm font-bold rounded-full">
                      Save {money(displayOriginalPrice - displayPrice, twoDecimals)}
                    </span>
                  </>
                ) : (
                  <span className="text-4xl font-bold text-gray-900">
                    {money(displayPrice, twoDecimals)}
                  </span>
                )}
              </div>

              {/* Short Description — keyword-bearing lede (SEO "3 Kings" — King 3) */}
              <p className="text-gray-600 leading-relaxed">
                {buildProductIntro(productData)}
              </p>

              {/* Same availability notice on tenant storefronts: search rows
                  deep-link "?size=" there too, so an out-of-stock or removed
                  bottle must say why it wasn't preselected. */}
              {preferredOffer && !linkedOffer && !explicitSeller.current && (
                <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  The suggested seller or size is unavailable. Review the current options below.
                </p>
              )}

              {/* ── PRIMARY PURCHASE BLOCK (audit item 6) ───────────────────────
                  Seller switcher, size chips, delivery estimate and the
                  add-to-cart action — nothing else competes here. Every
                  secondary option lives below this block. */}
              <SellerChoices sellers={vendors} selectedId={selectedVendor?._id}
                nearestId={productData.shoppingOffer?.subProductId} locationOrder={!!productData.locationOrder}
                onSelect={id => { explicitSeller.current = true; setActiveVendor(id); setActiveSize(''); }} />
              <SizeChoices sizes={vendorSizes} selected={selectedSizeData?._id || ''} onSelect={setActiveSize} />

              {/* Delivery estimate — compact destination picker feeding the
                  public POST /api/shipping/estimate endpoint (audit item 2). */}
              {selectedVendor && selectedSizeData && (
                <DeliveryEstimate items={[{ subProductId: selectedVendor._id, sizeId: selectedSizeData._id, quantity: localQuantity }]} />
              )}

              <PurchaseControls quantity={localQuantity} limits={limits} blocked={purchaseBlocked}
                adding={isAddingToCart} size={selectedSizeData?.displayName} seller={selectedVendor?.tenant.name}
                currency={displayCurrencySymbol} priceCurrency={displayCurrency} total={effectiveTotal} stockLabel={stockLabel}
                onChange={handleQuantityChange} onAdd={() => void handleAddToCart()} />

              {/* ── TRUST STRIP (audit item 11) — reassurance at the purchase
                  decision: seller identification, authenticity guarantee,
                  damage/wrong-item resolution, delivery commitment, real
                  payment providers, WhatsApp support and the verified-purchase
                  review count. Every claim links to an existing policy page. */}
              <TrustStrip productId={productId} sellerName={selectedVendor?.tenant.name}
                onViewReviews={viewReviews} />

              {/* ── SECONDARY (audit item 6) — bulk & wholesale options ────────
                  Pack rates and wholesale per-order caps collapsed behind
                  "Buying in bulk?" so they stop competing with the retail
                  purchase; the pack-rate impression fires once the section is
                  actually opened. */}
              {(hasPackPricing || limits.max > RETAIL_MAX_ORDER) && (
                <div ref={packImpressionRef}>
                  <details className="rounded-2xl border border-zinc-200 px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-zinc-800 [&::-webkit-details-marker]:hidden">
                      <Icon.PiArchive size={16} className="text-amber-600" aria-hidden />
                      Buying in bulk?
                      <span className="ml-auto text-xs font-medium text-amber-700">See bulk rates</span>
                    </summary>
                    <div className="mt-3 space-y-3">
                      {limits.max > RETAIL_MAX_ORDER && (
                        <p className="text-xs text-zinc-600">
                          Order up to {limits.max.toLocaleString('en-NG')} bottles of this size per order.
                        </p>
                      )}
                      {hasPackPricing && (
                        <PackPricingCard
                          sizeLabel={selectedSizeData?.displayName || selectedSizeData?.size}
                          currencySymbol={displayCurrencySymbol}
                          priceCurrency={displayCurrency}
                          packUnitPrice={packPricing.packUnitPrice as number}
                          packThreshold={packPricing.packThreshold as number}
                          packSavingsPct={packPricing.packSavingsPct}
                          normalPrice={displayPrice}
                          quantity={localQuantity}
                          packRateActive={packRateActive}
                          packThresholdRemaining={packThresholdRemaining}
                          onQuickAddPack={handleSetQuantityToPack}
                        />
                      )}
                    </div>
                  </details>
                </div>
              )}

              {marketplaceOffers && selectedSizeData && !purchaseBlocked && inStock && (
                <SizeUpgrade selected={selectedSizeData} sizes={vendorSizes} unitPrice={displayPrice} onSelect={setActiveSize} />
              )}

              <AddToProcurement line={{
                product: productId, name: productData.name,
                size: selectedSizeData?.displayName || effectiveSize || undefined,
                quantity: Math.max(1, localQuantity), unit: 'bottle', image: images[0]?.url,
              }} />

              {marketplaceOffers && selectedVendor && !purchaseBlocked && inStock && (
                <PremiumOffer product={productData} related={relatedProducts} sellerId={selectedVendor.tenant._id}
                  unitPrice={displayPrice} volume={selectedVolumeMl} />
              )}
              {marketplaceOffers && selectedVendor && inStock && !productData.isGiftPackaging && (
                <GiftOffer disabled={purchaseBlocked || isAddingToCart} onGift={() => void handleAddToCart(true)} />
              )}

              {/* WhatsApp ordering stays available but out of the primary
                  purchase block (audit item 6). */}
              <OrderWhatsAppButton
                productName={productData.name || 'this product'}
                size={selectedSizeData?.displayName || effectiveSize}
                quantity={localQuantity}
                unitPrice={effectiveUnitPrice}
                total={effectiveTotal}
                currencySymbol={displayCurrencySymbol}
                seller={selectedVendor?.tenant.name}
                packRateActive={packRateActive}
                outOfStock={purchaseBlocked || !inStock}
                productPath={productData.slug ? `/product/${encodeURIComponent(productData.slug)}` : undefined}
                disabled={purchaseBlocked || !effectiveSize || !inStock}
              />

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={handleAddToWishlist}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-medium transition-all ${
                    wishlistState.wishlistArray.some((item: any) => item.id === productData._id)
                      ? 'border-red-500 text-red-600 bg-red-50'
                      : 'border-gray-200 hover:border-gray-300 text-gray-700'
                  }`}
                >
                  {wishlistState.wishlistArray.some((item: any) => item.id === productData._id) ? (
                    <Icon.PiHeartFill size={18} className="text-red-500" />
                  ) : (
                    <Icon.PiHeart size={18} />
                  )}
                  {wishlistState.wishlistArray.some((item: any) => item.id === productData._id) ? 'Saved' : 'Save'}
                </button>

                <button
                  onClick={handleAddToCompare}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-medium transition-all ${
                    isProductInCompare
                      ? 'border-blue-500 text-blue-600 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300 text-gray-700'
                  }`}
                >
                  <Icon.PiScales size={18} />
                  {isProductInCompare ? 'In Compare' : 'Compare'}
                </button>

                <ShareButton
                  name={productData.name}
                  description={productData.shortDescription || productData.description}
                  url={shareUrl}
                />
              </div>

              <ShoppingBenefits />

              {/* Quick Info Cards */}
              <div className="grid grid-cols-3 gap-3">
                {productData.isAlcoholic && (
                  <div className="flex items-center justify-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                    <Icon.PiWine size={18} className="text-amber-600" />
                    <span className="text-xs font-semibold text-amber-700">18+ Required</span>
                  </div>
                )}
                {!!productData.abv && (
                  <div className="flex items-center justify-center gap-2 p-3 bg-gray-50 border border-gray-200 rounded-xl">
                    <Icon.PiFlask size={18} className="text-gray-600" />
                    <span className="text-xs font-semibold text-gray-700">{productData.abv}% ABV</span>
                  </div>
                )}
                {!!selectedVolumeMl && (
                  <div className="flex items-center justify-center gap-2 p-3 bg-gray-50 border border-gray-200 rounded-xl">
                    <Icon.PiDrop size={18} className="text-gray-600" />
                    <span className="text-xs font-semibold text-gray-700">{selectedVolumeMl}ml</span>
                  </div>
                )}
              </div>

              {/* Product Meta - Enhanced */}
              <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                {productData.sku && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiBarcode size={14} /> SKU
                    </span>
                    <span className="font-mono text-gray-900">{productData.sku}</span>
                  </div>
                )}
                {productData.barcode && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiBarcode size={14} /> Barcode
                    </span>
                    <span className="font-mono text-gray-900">{productData.barcode}</span>
                  </div>
                )}
                {productData.category && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiTag size={14} /> Category
                    </span>
                    {productData.category?.slug ? (
                      <Link
                        href={`/shop?category=${encodeURIComponent(productData.category.slug)}`}
                        className="font-medium text-gray-900 transition-colors hover:underline"
                      >
                        {productData.category.name}
                      </Link>
                    ) : (
                      <span className="font-medium text-gray-900">{productData.category.name || productData.category}</span>
                    )}
                  </div>
                )}
                {productData.subCategory?.name && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiTag size={14} /> Style
                    </span>
                    {productData.subCategory?.slug && productData.category?.slug ? (
                      <Link
                        href={`/shop?category=${encodeURIComponent(productData.category.slug)}&subcategory=${encodeURIComponent(productData.subCategory.slug)}`}
                        className="font-medium text-gray-900 transition-colors hover:underline"
                      >
                        {productData.subCategory.name}
                      </Link>
                    ) : (
                      <span className="font-medium text-gray-900">{productData.subCategory.name}</span>
                    )}
                  </div>
                )}
                {productData.originCountry && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiGlobe size={14} /> Origin
                    </span>
                    <span className="font-medium text-gray-900">{productData.originCountry}</span>
                  </div>
                )}
                {productData.region && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiMapPin size={14} /> Region
                    </span>
                    <span className="font-medium text-gray-900">{productData.region}</span>
                  </div>
                )}
                {productData.producer && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiFactory size={14} /> Producer
                    </span>
                    <span className="font-medium text-gray-900">{productData.producer}</span>
                  </div>
                )}
                {!!productData.abv && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 flex items-center gap-2">
                      <Icon.PiFlask size={14} /> Alcohol
                    </span>
                    <span className="font-medium text-gray-900">{productData.abv}% ABV</span>
                  </div>
                )}
                <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                  <span className="text-gray-500 flex items-center gap-2">
                    <Icon.PiPackage size={14} /> Status
                  </span>
                  <span className={`font-bold ${inStock ? 'text-green-600' : 'text-red-600'}`}>
                    {inStock ? '✓ In Stock' : '✗ Out of Stock'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs Section — "product-reviews" is the scroll target for the PDP
          trust strip's verified-purchase reviews line (audit item 11). */}
      <section id="product-reviews" className="py-12 bg-gray-50 border-t border-gray-200">
        <div className="container mx-auto px-4">
          {/* Tab Navigation */}
          <div className="flex gap-2 mb-8 overflow-x-auto pb-2">
            {[
              { id: 'description', label: 'Description', icon: Icon.PiFileText },
              { id: 'specifications', label: 'Specifications', icon: Icon.PiList },
              { id: 'reviews', label: 'Reviews', icon: Icon.PiChatCircle },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 rounded-xl font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-gray-900 text-white shadow-lg'
                    : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                <tab.icon size={18} />
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content — reviews bring their own cards, so they skip the white panel */}
          <div
            className={
              activeTab === 'reviews'
                ? ''
                : 'bg-white rounded-2xl p-6 md:p-8 shadow-sm'
            }
          >
            {activeTab === 'description' && (
              <div className="max-w-4xl">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-2xl font-bold text-gray-900">Product Description</h2>
                  <ProductDescriptionAudio
                    description={productData.description}
                    shortDescription={productData.shortDescription}
                  />
                </div>
                <div 
                  dangerouslySetInnerHTML={{ 
                    __html: productData.description || productData.shortDescription || 'No description available.' 
                  }}
                  className="text-gray-600 leading-relaxed prose"
                />
              </div>
            )}
            {activeTab === 'specifications' && (
              <ProductSpecifications productData={{ ...productData, volumeMl: selectedVolumeMl }} />
            )}
            {activeTab === 'reviews' && (
              <ProductReviews productId={productData._id} />
            )}
          </div>
        </div>
      </section>

      {/* Bought-together bundle — hides itself when there is no data. The
          selected size keeps the bundle's base line on the EXACT variant the
          shopper picked (price + ids), not the card-advertised bottle. */}
      <BoughtTogether
        product={productData}
        selectedSize={
          selectedSizeData
            ? {
                size: selectedSizeData.size,
                sizeId: selectedSizeData._id,
                subProductId: selectedVendor?._id,
                tenantId: selectedVendor?.tenant?._id,
                vendorName: selectedVendor?.tenant?.name,
                price: selectedSizeData.price,
                label: selectedSizeData.displayName || selectedSizeData.size,
              }
            : null
        }
      />

      {/* Related Products — RelatedProducts owns the whole section (heading,
          "View All", arrows and slider). Wrapping it in another section with a
          duplicate heading nested two <section>s, doubled the padding, and left
          a second, inert pair of arrows on the page. */}
      <RelatedProducts
        products={relatedProducts}
        viewAllHref={
          productData?.category?.slug
            ? `/shop?category=${encodeURIComponent(productData.category.slug)}`
            : '/shop'
        }
      />

      {/* Paid placements disclosed above the Step-Up rail (Task 10) — the
          rail itself stays 100% organic. Hides itself when empty. */}
      {sponsoredUpSells.length > 0 && (
        <section
          aria-label="Sponsored picks"
          className="bg-white border-t border-gray-100 py-6"
        >
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <ul className="space-y-3">
              {sponsoredUpSells.map((p) => (
                <li key={p._id} className="flex items-center gap-3">
                  <SponsoredBadge />
                  <Image
                    src={p.images?.[0]?.url ?? '/placeholder.svg'}
                    alt={p.name}
                    width={48}
                    height={48}
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <Link
                    href={(() => {
                      // The advertised bottle preselected, so the price the
                      // shopper clicked is the price the page shows.
                      const sizeId = cardAdvertisedPrice(p).sizeId;
                      return sizeId ? `/product/${p.slug}?size=${encodeURIComponent(sizeId)}` : `/product/${p.slug}`;
                    })()}
                    onClick={() =>
                      // Paid placement: the CPC click is attributed before
                      // navigation — a failed call never blocks the click.
                      p.source === 'sponsored' && fireSponsoredClick(p.adCampaignId)
                    }
                    className="text-sm font-medium text-gray-900 hover:underline"
                  >
                    {p.name}
                  </Link>
                  <span className="ml-auto text-sm font-semibold text-gray-900 text-right">
                    {(() => {
                      // The advertised price names its bottle (audit 2026-12-04).
                      const adv = cardAdvertisedPrice(p);
                      if (adv.price === null) return '';
                      return (
                        <>
                          {adv.isFrom ? 'From ' : ''}
                          {marketFormat(adv.price as number, (v) => `₦${v.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`, (p as { priceRange?: { currency?: string } }).priceRange?.currency || 'NGN')}
                          {adv.sizeLabel && (
                            <span className="ml-1 text-xs font-medium text-gray-500">· {adv.sizeLabel}</span>
                          )}
                        </>
                      );
                    })()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Premium upsell rail — same section component, hides itself when empty. */}
      <RelatedProducts
        products={organicUpSells}
        title="Step Up Your Pick"
      />

      {/* Image Modal */}
      {showImageModal && (
        <div 
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setShowImageModal(false)}
        >
          <button
            onClick={() => setShowImageModal(false)}
            className="absolute top-4 right-4 w-12 h-12 bg-white/10 rounded-full flex items-center justify-center hover:bg-white/20 transition-colors z-10"
          >
            <Icon.PiX size={24} className="text-white" />
          </button>
          <div className="w-full max-w-5xl aspect-square relative" onClick={(e) => e.stopPropagation()}>
            <Swiper
              modules={[Navigation, Pagination]}
              navigation
              pagination={{ clickable: true }}
              initialSlide={activeImageIndex}
              className="w-full h-full"
            >
              {images.map((img: any, index: number) => (
                <SwiperSlide key={index}>
                  <div className="relative w-full h-full">
                    <Image
                      src={img.url}
                      alt={img.alt || `${productData.name} ${index + 1}`}
                      fill
                      className="object-contain"
                      sizes="100vw"
                    />
                  </div>
                </SwiperSlide>
              ))}
            </Swiper>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetail;
