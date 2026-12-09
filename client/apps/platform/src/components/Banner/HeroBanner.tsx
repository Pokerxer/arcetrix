'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Image from '@/components/UI/OptimizedImage';
import Link from 'next/link';
import * as Icon from 'react-icons/pi';
import { motion, AnimatePresence, Variants, useReducedMotion } from 'framer-motion';
import { BannerClickLayer } from './banner-link';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { bannerPlacementPath, viewportBannerDevice } from '@/lib/banner-request';
import { DELIVERY_COPY } from '@/lib/deliveryCopy';
import type { BannerData } from './hero-banner-types';

interface HeroBannerProps {
  placement?: string;
  limit?: number;
  autoPlay?: boolean;
  showControls?: boolean;
  showIndicators?: boolean;
  /** @deprecated Banners are always sourced from the database. Kept for caller compatibility. */
  useFallback?: boolean;
  /** Called once when the database has no banners for this placement or the request fails. */
  onEmpty?: () => void;
  initialBanners?: BannerData[];
  initialBannersComplete?: boolean;
}

const HeroBanner: React.FC<HeroBannerProps> = ({
  placement = 'home_hero',
  limit = 5,
  autoPlay = true,
  showControls = true,
  showIndicators = true,
  onEmpty,
  initialBanners = [],
  initialBannersComplete = false,
}) => {
  const [banners, setBanners]       = useState<BannerData[]>(initialBanners);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading]       = useState(!initialBannersComplete);
  const [direction, setDirection]   = useState(0);
  const [isPaused, setIsPaused]     = useState(false);
  const [imgErrors, setImgErrors]   = useState<Record<string, boolean>>({});
  const reduceMotion = useReducedMotion();
  // Phones (< sm). The artwork is a wide desktop banner; on a phone it must
  // never be cropped (see `fitContain`). Starts false so SSR and the first
  // client render agree.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsPhone(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  // Respect prefers-reduced-motion: no auto-advancing, parallax, or blur wipes.
  const effectiveAutoPlay = autoPlay && !reduceMotion;

  useEffect(() => {
    if (initialBannersComplete) return;
    const fetchBanners = async () => {
      try {
        setLoading(true);
        const res = await fetchWithAuth(bannerPlacementPath(placement, limit, viewportBannerDevice()), { skipAuthRefresh: true });
        if (!res.ok) throw new Error('Banner request failed');
        const data = await res.json();
        if (data.success && Array.isArray(data.data) && data.data.length > 0) {
          setBanners(data.data);
          return;
        }
        // No banners for this placement.
        onEmpty?.();
      } catch {
        onEmpty?.();
      } finally {
        setLoading(false);
      }
    };
    fetchBanners();
  }, [placement, limit, onEmpty, initialBannersComplete]);

  // The hero is database-backed only. During loading we show a neutral frame;
  // after loading, an empty or failed request renders no promotional content.
  const slides = banners;
  const hasSlides = slides.length > 0;

  // `currentIndex` can outlive a shrinking slide array, so fall back to the
  // first database-backed slide rather than crashing.
  // May be undefined only when slides is empty — guarded by `hasSlides` in the
  // render (after every hook) so we never dereference an empty set.
  const slide = slides[currentIndex] ?? slides[0];
  // All the per-slide display controls below read from `slide`, but it is only
  // undefined when `hasSlides` is false — in which case the render tail returns
  // early and none of that JSX runs. Use a safe empty object for those derived
  // values so the (dead in that case) reads can't throw on `undefined`.
  const cur = slide ?? ({} as BannerData);
  const imgSrc = imgErrors[cur._id] ? undefined : slide?.image?.url;
  // Animated GIFs must skip the Next image optimizer so they keep animating.
  const gifSrc = imgSrc ? /\.gif(\?|$)/i.test(imgSrc) : false;

  // ---- Per-banner display controls --------------------------------------
  // Every hardcoded blur/alpha below is SCALED by these, never replaced. At
  // 100 the emitted CSS is byte-identical to the original design.
  const clamp01 = (n: number | undefined, d = 100) => Math.max(0, Math.min(100, n ?? d)) / 100;
  const blurK = clamp01(cur.blurIntensity);
  // The frame is a purpose-built 2:1, so 'contain' is the safe default: a 2:1
  // image fills it exactly, and anything else letterboxes rather than losing
  // content. Admins can opt into cropping with imageFit: 'cover'.
  //
  // Image-only artworks carry their headline/price IN the image, and are wider
  // than 2:1 (2.2–3:1). On a phone the old 280px minimum turned the frame into
  // ~1.34:1, so 'cover' cut off up to half the artwork — headline included.
  // Phones therefore always fit the whole artwork (and the frame drops the
  // minimum below), whatever imageFit says. Desktop keeps the admin's choice.
  // The fit itself is CSS (`max-sm:object-contain`, no hydration flash);
  // `isPhone` only flattens the parallax, whose 1.08 scale would crop again.
  const imageOnly = !(cur.title || cur.subtitle || cur.description || (cur.ctaText && cur.ctaLink && cur.ctaLink !== '#'));
  const coverDesktop = cur.imageFit === 'cover';
  const fitContain = !coverDesktop || (isPhone && imageOnly);

  // A fully designed banner carries its own headline, CTA and feature row in
  // the artwork. When the admin leaves every copy field empty we treat it as
  // image-only and render no overlay at all — otherwise the trust pills and
  // CTA would sit on top of the ones baked into the image.
  const hasCta = !!(cur.ctaText && cur.ctaLink && cur.ctaLink !== '#');
  const hasCopy = !!(cur.title || cur.subtitle || cur.description || hasCta);
  // Image-only slides keep the 2:1 frame on phones (no 280px minimum, which
  // only exists to give overlay copy room) so the artwork fills it.
  const phoneFrame = hasCopy
    ? (placement === 'home_hero' ? 'max-sm:grid max-sm:aspect-auto max-sm:max-h-none' : '')
    : 'max-sm:min-h-0';
  const isHomeHero = placement === 'home_hero';
  const hasMultipleSlides = slides.length > 1;
  const showArrows = showControls && hasMultipleSlides;
  const showDots = showIndicators && hasMultipleSlides;
  const mobileCopySpacing = showArrows || showDots ? 'max-sm:pt-4 max-sm:pb-16' : 'max-sm:py-4';
  const arrowPosition = isHomeHero
    ? 'max-sm:bottom-2 sm:top-1/2 sm:-translate-y-1/2'
    : 'top-1/2 -translate-y-1/2';

  // The gradient/vignette exists only to make overlay copy legible, so an
  // image-only banner defaults to none of it — otherwise a designed artwork
  // arrives pre-washed. An explicit gradientIntensity always wins.
  const gradK = clamp01(cur.gradientIntensity, hasCopy ? 100 : 0);

  // `+(...).toFixed(2)` drops trailing zeros: 14 * 1 -> "14px", not "14.00px".
  const bpx = (n: number) => `blur(${+(n * blurK).toFixed(2)}px)`;
  // Hex alpha pair scaled by gradK: 242 at full strength -> "f2".
  const hexA = (a: number) => Math.round(a * gradK).toString(16).padStart(2, '0');
  const rgbaA = (a: number) => +(a * gradK).toFixed(3);
  // Tailwind's `backdrop-blur-md` IS blur(12px); at blurK 0 we emit no property
  // at all rather than blur(0px).
  const chromeBlur = (px = 12): React.CSSProperties => {
    if (blurK === 0) return {};
    const v = `blur(${+(px * blurK).toFixed(2)}px)`;
    return { backdropFilter: v, WebkitBackdropFilter: v };
  };

  // Cinematic transition — layered parallax (dolly) + rack-focus + light-wipe
  // Background, gradient, and text move at different parallax depths. When the
  // visitor prefers reduced motion we collapse every layer to a simple opacity
  // cross-fade with no transform, scale, or blur.
  const slideVariants = reduceMotion
    ? { enter: { opacity: 0 }, center: { zIndex: 1, opacity: 1 }, exit: { zIndex: 0, opacity: 0 } }
    : {
        enter:  (d: number) => ({ opacity: 0, scale: 1.18, filter: bpx(14) }),
        center: { zIndex: 1, opacity: 1, scale: 1, filter: bpx(0) },
        exit:   (d: number) => ({ zIndex: 0, opacity: 0, scale: 0.94, filter: bpx(12) }),
      };

  // Parallax depth layers — background drifts opposite to foreground.
  // In `contain` mode the parallax is flattened: its resting scale of 1.08
  // crops ~8%, which would defeat the point of fitting the whole image.
  const bgParallaxVariants: Variants = (reduceMotion || fitContain)
    ? { enter: {}, center: {}, exit: {} }
    : {
        enter:  (d: number) => ({ x: d > 0 ? '6%' : '-6%', scale: 1.18 }),
        center: { x: '0%', scale: 1.08 },
        exit:   (d: number) => ({ x: d < 0 ? '6%' : '-6%', scale: 1.14 }),
      };

  // Gradient/light layer — drifts slower (midground) + a directional light-wipe opacity
  const midParallaxVariants: Variants = reduceMotion
    ? { enter: { opacity: 1 }, center: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        enter:  (d: number) => ({ x: d > 0 ? '3%' : '-3%', opacity: 0 }),
        center: { x: '0%', opacity: 1 },
        exit:   (d: number) => ({ x: d < 0 ? '3%' : '-3%', opacity: 0 }),
      };

  // Staggered text entrance — badge → title → desc → CTA → pills
  const containerVariants: Variants = {
    initial: { opacity: 1 },
    animate: { opacity: 1, transition: { staggerChildren: reduceMotion ? 0 : 0.12, delayChildren: reduceMotion ? 0 : 0.3 } },
    exit:    { opacity: 1, transition: { staggerChildren: reduceMotion ? 0 : 0.035, staggerDirection: -1 } },
  };

  const textVariants: Variants = reduceMotion
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        initial:  { y: 36, opacity: 0, filter: bpx(10) },
        animate:  { y: 0, opacity: 1, filter: bpx(0), transition: { duration: 0.85, ease: [0.16, 1, 0.3, 1] } },
        exit:     { y: -22, opacity: 0, filter: bpx(8), transition: { duration: 0.4, ease: [0.4, 0, 1, 1] } },
      };

  const btnVariants: Variants = reduceMotion
    ? { initial: { opacity: 1 }, animate: { opacity: 1 } }
    : {
        initial:  { scale: 0.82, opacity: 0, y: 18, filter: bpx(6) },
        animate:  { scale: 1, opacity: 1, y: 0, filter: bpx(0), transition: { duration: 0.7, ease: [0.34, 1.56, 0.64, 1] } },
      };

  // Auto-advance
  useEffect(() => {
    if (!effectiveAutoPlay || slides.length <= 1 || isPaused || loading) return;
    const interval = slides[currentIndex]?.autoplay?.interval || 6000;
    const timer = setInterval(() => {
      setDirection(1);
      setCurrentIndex(p => (p + 1) % slides.length);
    }, interval);
    return () => clearInterval(timer);
  }, [effectiveAutoPlay, slides, currentIndex, isPaused, loading]);

  const handleNext = useCallback(() => {
    setDirection(1);
    setCurrentIndex(p => (p + 1) % slides.length);
  }, [slides.length]);

  const handlePrev = useCallback(() => {
    setDirection(-1);
    setCurrentIndex(p => (p - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const handleDotClick = (i: number) => {
    setDirection(i > currentIndex ? 1 : -1);
    setCurrentIndex(i);
  };

  const trackClick = async (id: string) => {
    if (!id) return;
    try { await fetch(`/api/banners/${id}/click`, { method: 'POST', keepalive: true }); } catch {}
  };

  // Record one impression per real banner per mount, when it first becomes the
  // visible slide — pairs with click tracking so CTR has a denominator.
  const seenImpressions = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (loading) return;
    const id = slides[currentIndex]?._id;
    if (!id || seenImpressions.current.has(id)) return;
    seenImpressions.current.add(id);
    fetch(`/api/banners/${id}/impression`, { method: 'POST', keepalive: true }).catch(() => {});
  }, [currentIndex, slides, loading]);

  const contentPos = (p = 'center') => ({
    'top-left': 'items-start justify-start', 'top-center': 'items-start justify-center', 'top-right': 'items-start justify-end',
    'center-left': 'items-center justify-start', center: 'items-center justify-center', 'center-right': 'items-center justify-end',
    'bottom-left': 'items-end justify-start', 'bottom-center': 'items-end justify-center', 'bottom-right': 'items-end justify-end',
  }[p] ?? 'items-center justify-center');

  const textAlign = (a = 'center') => ({ left: 'text-left', right: 'text-right', center: 'text-center' }[a] ?? 'text-center');

  const ctaClass = (style = 'primary') => {
    if (style === 'primary')   return 'bg-gradient-to-r from-red-700 to-red-800 hover:from-red-800 hover:to-red-900 text-white shadow-lg shadow-red-900/40 ring-1 ring-amber-400/30';
    // Blur moved to an inline style so `blurIntensity` can scale it.
    if (style === 'secondary') return 'bg-white/12 border border-amber-300/35 text-white hover:bg-white/22 shadow-[0_2px_18px_rgba(245,176,66,0.18)]';
    return 'bg-transparent text-white hover:underline';
  };

  // No database slides: every hook above has run, so this
  // conditional return is safe per the Rules of Hooks. While loading we render
  // a spinner (banners may still arrive); once the fetch settles empty we render
  // nothing so the caller's empty state (e.g. the shop hero's themed gradient
  // frame) takes over.
  if (!hasSlides) {
    return loading ? (
      <div className="relative w-full aspect-[2/1] min-h-[280px] max-sm:min-h-0 max-h-[80vh] bg-[#1A1A2E] overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-10 h-10 border-3 border-red-700/30 border-t-red-600 rounded-full animate-spin" />
        </div>
      </div>
    ) : null;
  }

  return (
    <div
      className={`relative w-full aspect-[2/1] min-h-[280px] max-h-[80vh] overflow-hidden ${phoneFrame}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="Promotional banners"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      <AnimatePresence initial={false} custom={direction} mode="sync">
        <motion.div
          key={slide._id}
          custom={direction}
          role="group"
          aria-roledescription="slide"
          aria-label={`${currentIndex + 1} of ${slides.length}: ${slide.title || 'promotion'}`}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            opacity: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
            scale: { duration: 1.1, ease: [0.16, 1, 0.3, 1] },
            filter: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
          }}
          // Stack incoming and outgoing slides in one cell so mobile copy
          // can set the frame height while both slides cross-fade.
          className={`absolute inset-0 ${isHomeHero && hasCopy ? 'max-sm:relative max-sm:col-start-1 max-sm:row-start-1' : ''}`}
        >
          {/* Background — deepest parallax layer (background image) */}
          <div
            className="absolute inset-0 overflow-hidden"
            // Only in `contain` mode: the letterbox bars need a colour. In
            // `cover` mode the image fills the frame, so painting this would
            // be invisible anyway — left off to keep the shipped output exact.
            style={fitContain || imageOnly ? { backgroundColor: slide.backgroundColor || '#1A1A2E' } : undefined}
          >
            <motion.div
              custom={direction}
              variants={bgParallaxVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: 'spring', stiffness: 90, damping: 28, mass: 1.4 },
                scale: { duration: 1.3, ease: [0.16, 1, 0.3, 1] },
              }}
              className="absolute inset-0"
            >
              {imgSrc && (
                <Image
                  src={imgSrc}
                  alt={slide.image.alt || slide.title || ''}
                  fill
                  className={!coverDesktop ? 'object-contain' : imageOnly ? 'object-cover max-sm:object-contain' : 'object-cover'}
                  priority
                  sizes="100vw"
                  unoptimized={gifSrc}
                  onError={() => setImgErrors(p => ({ ...p, [slide._id]: true }))}
                />
              )}
            </motion.div>
            {/* Dark overlay */}
            {(slide.overlayOpacity ?? 0) > 0 && (
              <div className="absolute inset-0" style={{ backgroundColor: `rgba(0,0,0,${(slide.overlayOpacity ?? 0) / 100})` }} />
            )}
          </div>

          {/* Midground — gradient + vignette drift at mid-depth (slower parallax).
              Skipped outright when the admin has dialled the gradient to 0. */}
          {gradK > 0 && (
            <motion.div
              custom={direction}
              variants={midParallaxVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: 'spring', stiffness: 120, damping: 30, mass: 1 },
                opacity: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
              }}
              className="absolute inset-0 pointer-events-none"
            >
              {/* Cinematic golden-hour gradient — warm depth-of-field treatment */}
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(110deg, ${slide.backgroundColor || '#1A1A2E'}${hexA(242)} 0%, ${slide.backgroundColor || '#1A1A2E'}${hexA(179)} 32%, ${slide.backgroundColor || '#1A1A2E'}${hexA(64)} 60%, transparent 78%), radial-gradient(ellipse at 78% 28%, rgba(245, 176, 66, ${rgbaA(0.22)}) 0%, transparent 45%), linear-gradient(to top, ${slide.backgroundColor || '#1A1A2E'}${hexA(230)} 0%, transparent 38%)`,
                }}
              />
              {/* Cinematic vignette for depth-of-field feel */}
              <div
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(ellipse at center, transparent 52%, rgba(0,0,0,${rgbaA(0.42)}) 100%)`,
                }}
              />
              {/* Light-wipe sweep — directional light bleed that fades with the slide */}
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(${direction > 0 ? 105 : 255}deg, transparent 40%, rgba(245,176,66,${rgbaA(0.10)}) 55%, transparent 72%)`,
                }}
              />
            </motion.div>
          )}

          {/* Whole-slide click-through — sits above the imagery but below the
              text/CTA layer so the button keeps its own link behaviour. */}
          <BannerClickLayer banner={slide} ariaLabel={slide.title || 'Open promotion'} />

          {/* Content — omitted entirely for image-only banners */}
          {hasCopy && (
          <div className={`pointer-events-none relative z-10 container mx-auto px-4 sm:px-5 md:px-10 h-full flex ${contentPos(slide.contentPosition)} ${isHomeHero ? `max-sm:h-auto max-sm:min-h-[280px] ${mobileCopySpacing}` : ''}`}>
            <motion.div
              variants={containerVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className={`max-w-2xl ${textAlign(slide.textAlignment || 'left')} ${isHomeHero ? 'max-sm:min-w-0 max-sm:break-words' : ''}`}
            >

              {/* Badge */}
              {slide.subtitle && (
                <motion.div variants={textVariants} className="mb-3 sm:mb-4">
                  <span style={chromeBlur()} className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 bg-amber-400/12 rounded-full text-xs sm:text-sm font-semibold text-amber-100 border border-amber-300/25 shadow-[0_2px_12px_rgba(245,176,66,0.18)] max-w-full">
                    <Icon.PiSparkleFill className="text-amber-300 shrink-0" size={13} />
                    <span className={isHomeHero ? 'min-w-0 sm:truncate' : 'truncate'}>{slide.subtitle}</span>
                  </span>
                </motion.div>
              )}

              {/* Title — Kavoon display for cinematic hero presence. Mobile
                  steps the scale down so a 360px frame can hold the copy. */}
              {slide.title && (
                <motion.h2
                  variants={textVariants}
                  className={`text-2xl sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-black text-white mb-2 sm:mb-3 leading-[1.05] tracking-tight drop-shadow-[0_2px_24px_rgba(0,0,0,0.55)] ${isHomeHero ? 'sm:line-clamp-4' : 'line-clamp-4'}`}
                  style={{ fontFamily: "var(--font-kavoon), 'Kavoon', serif", color: slide.textColor }}
                >
                  {slide.title}
                </motion.h2>
              )}

              {/* Description */}
              {slide.description && (
                <motion.p
                  variants={textVariants}
                  className={`text-sm md:text-lg text-white/80 mb-4 sm:mb-6 max-w-lg leading-relaxed ${isHomeHero ? 'sm:line-clamp-3' : 'line-clamp-3'}`}
                  style={{ color: slide.textColor }}
                >
                  {slide.description}
                </motion.p>
              )}

              {/* CTA */}
              {hasCta && (
                <motion.div variants={btnVariants}>
                  {slide.linkType === 'external' ? (
                    <a
                      href={slide.ctaLink!}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackClick(slide._id)}
                      style={slide.ctaStyle === 'secondary' ? chromeBlur() : undefined}
                      className={`pointer-events-auto inline-flex items-center gap-2 px-5 py-3 sm:px-8 sm:py-4 rounded-full font-bold text-xs sm:text-sm transition-all duration-300 ${ctaClass(slide.ctaStyle)}`}
                    >
                      {slide.ctaText} <Icon.PiArrowRight size={16} />
                    </a>
                  ) : (
                    <Link
                      href={slide.ctaLink!}
                      onClick={() => trackClick(slide._id)}
                      style={slide.ctaStyle === 'secondary' ? chromeBlur() : undefined}
                      className={`pointer-events-auto inline-flex items-center gap-2 px-5 py-3 sm:px-8 sm:py-4 rounded-full font-bold text-xs sm:text-sm transition-all duration-300 ${ctaClass(slide.ctaStyle)}`}
                    >
                      {slide.ctaText} <Icon.PiArrowRight size={16} />
                    </Link>
                  )}
                </motion.div>
              )}

              {/* Trust pills */}
              <motion.div
                variants={textVariants}
                className="hidden sm:flex flex-wrap gap-3 mt-6"
              >
                {[
                  { icon: <Icon.PiTruck size={14} />, label: DELIVERY_COPY.compact },
                  { icon: <Icon.PiSealCheck size={14} />, label: 'Authentic Products' },
                  { icon: <Icon.PiLockKey size={14} />, label: 'Secure Checkout' },
                ].map(({ icon, label }) => (
                  <div key={label} style={chromeBlur()} className="flex items-center gap-2 px-4 py-2 bg-white/8 rounded-full text-xs text-white/90 border border-white/12">
                    <span className="text-amber-300">{icon}</span>
                    {label}
                  </div>
                ))}
              </motion.div>
            </motion.div>
          </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Nav arrows */}
      {showArrows && (
        <>
          <motion.button
            initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }}
            whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }}
            onClick={handlePrev}
            style={chromeBlur()}
            className={`absolute left-1.5 sm:left-4 ${arrowPosition} z-20 w-11 h-11 md:w-13 md:h-13 rounded-full bg-black/30 border border-amber-300/25 flex items-center justify-center text-white hover:bg-black/50 hover:border-amber-300/50 transition-all`}
            aria-label="Previous slide"
          >
            <Icon.PiCaretLeft size={20} />
          </motion.button>
          <motion.button
            initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }}
            whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }}
            onClick={handleNext}
            style={chromeBlur()}
            className={`absolute right-1.5 sm:right-4 ${arrowPosition} z-20 w-11 h-11 md:w-13 md:h-13 rounded-full bg-black/30 border border-amber-300/25 flex items-center justify-center text-white hover:bg-black/50 hover:border-amber-300/50 transition-all`}
            aria-label="Next slide"
          >
            <Icon.PiCaretRight size={20} />
          </motion.button>
        </>
      )}

      {/* Dots */}
      {showDots && (
        <div className="absolute bottom-3 sm:bottom-8 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleDotClick(i)}
              aria-label={`Go to slide ${i + 1} of ${slides.length}`}
              aria-current={i === currentIndex ? 'true' : undefined}
              className={`h-2 rounded-full transition-all duration-300 ${i === currentIndex ? 'bg-amber-400 w-7 shadow-[0_0_10px_rgba(245,176,66,0.6)]' : 'bg-white/35 hover:bg-white/60 w-2'}`}
            />
          ))}
        </div>
      )}

      {/* Progress bar — warm amber on brand red */}
      {effectiveAutoPlay && slides.length > 1 && !isPaused && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white/10 z-20">
          <motion.div
            key={`pb-${slide._id}`}
            className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-red-500"
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: (slides[currentIndex]?.autoplay?.interval || 6000) / 1000, ease: 'linear' }}
          />
        </div>
      )}
    </div>
  );
};

export default HeroBanner;
