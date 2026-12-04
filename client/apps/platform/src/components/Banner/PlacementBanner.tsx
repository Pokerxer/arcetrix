'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { PiArrowRightBold } from 'react-icons/pi';
import { gtagEvent } from '@/lib/gtag';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { bannerPlacementPath, viewportBannerDevice } from '@/lib/banner-request';
import { BannerClickLayer } from './banner-link';

export interface BannerData {
  _id: string;
  title?: string;
  subtitle?: string;
  description?: string;
  type?: string;
  placement?: string;
  ctaText?: string;
  ctaLink?: string;
  ctaStyle?: string;
  linkType?: string;
  imageClickable?: boolean;
  backgroundColor?: string;
  textColor?: string;
  overlayOpacity?: number;
  textAlignment?: string;
  contentPosition?: string;
  imageFit?: 'contain' | 'cover';
  image?: { url?: string; alt?: string };
  mobileImage?: { url?: string; alt?: string };
  priority?: string;
}

const POSITION: Record<string, [string, string]> = {
  'top-left':      ['justify-start items-start', 'text-left'],
  'top-center':    ['justify-start items-center', 'text-center'],
  'top-right':     ['justify-start items-end', 'text-right'],
  'center-left':   ['justify-center items-start', 'text-left'],
  center:          ['justify-center items-center', 'text-center'],
  'center-right':  ['justify-center items-end', 'text-right'],
  'bottom-left':   ['justify-end items-start', 'text-left'],
  'bottom-center': ['justify-end items-center', 'text-center'],
  'bottom-right':  ['justify-end items-end', 'text-right'],
};
const TEXT_ALIGNMENT: Record<string, string> = { left: 'text-left', center: 'text-center', right: 'text-right' };
const CTA_STYLE: Record<string, string> = {
  primary: 'bg-orange-500 text-white hover:bg-orange-600',
  secondary: 'bg-white text-gray-900 hover:bg-gray-100',
  outline: 'border-2 border-white text-white hover:bg-white/10',
  text: 'text-white underline underline-offset-4 hover:decoration-2',
  custom: 'bg-gray-900 text-white hover:bg-gray-800',
};

type Variant = 'hero' | 'compact' | 'footer' | 'sidebar';
const ASPECT: Record<string, string> = { home_secondary: '3/1' };
const EMPTY: BannerData[] = [];

function BannerArtwork({ banner, className }: { banner: BannerData; className: string }) {
  const image = banner.image?.url ? banner.image : banner.mobileImage;
  if (!image?.url) return null;
  return (
    <picture>
      {banner.image?.url && banner.mobileImage?.url && (
        <source media="(max-width: 767px)" srcSet={banner.mobileImage.url} />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image.url} alt={image.alt || banner.title || 'Promotion'} className={className} loading="lazy" />
    </picture>
  );
}

export default function PlacementBanner({
  placement,
  variant = 'hero',
  limit = 1,
  className = '',
  initialBanners = EMPTY,
  initialBannersComplete = false,
}: {
  placement: string;
  variant?: Variant;
  limit?: number;
  className?: string;
  initialBanners?: BannerData[];
  initialBannersComplete?: boolean;
}) {
  const [loaded, setLoaded] = useState<{ placement: string; banners: BannerData[] }>();
  const banner = (initialBannersComplete ? initialBanners : loaded?.placement === placement ? loaded.banners : initialBanners)[0];
  const surface = useRef<HTMLDivElement>(null);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (initialBannersComplete) return;
    const controller = new AbortController();
    fetchWithAuth(bannerPlacementPath(placement, limit, viewportBannerDevice()), {
      cache: 'no-store', signal: controller.signal, skipAuthRefresh: true,
    })
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!controller.signal.aborted) setLoaded({ placement, banners: Array.isArray(data?.data) ? data.data : [] });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [initialBannersComplete, placement, limit]);

  useEffect(() => {
    if (!banner || !surface.current || seen.current.has(banner._id)) return;
    const record = () => {
      if (seen.current.has(banner._id)) return;
      seen.current.add(banner._id);
      fetch(`/api/banners/${banner._id}/impression`, { method: 'POST', keepalive: true }).catch(() => {});
      gtagEvent('view_promotion', { promotion_id: banner._id, promotion_name: banner.title, creative_slot: placement });
    };
    if (typeof IntersectionObserver === 'undefined') {
      record();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      record();
      observer.disconnect();
    }, { threshold: 0.25 });
    observer.observe(surface.current);
    return () => observer.disconnect();
  }, [banner, placement]);

  if (!banner) return null;

  const trackSelection = () => gtagEvent('select_promotion', {
    promotion_id: banner._id, promotion_name: banner.title, creative_slot: placement,
  });
  const hasMedia = Boolean(banner.image?.url || banner.mobileImage?.url);
  const hasCta = Boolean(banner.ctaText && banner.ctaLink && banner.ctaLink !== '#');
  const isExternal = banner.linkType === 'external';
  const [position, defaultAlignment] = POSITION[banner.contentPosition || (variant === 'sidebar' ? 'bottom-left' : 'center')] || POSITION.center;
  const alignment = TEXT_ALIGNMENT[banner.textAlignment || ''] || defaultAlignment;
  const artworkFit = banner.imageFit === 'contain' ? 'object-contain' : 'object-cover';
  const strip = variant === 'compact' || variant === 'footer';
  const textColor = banner.textColor || '#fff';
  const cta = hasCta && (
    <Link href={banner.ctaLink!} target={isExternal ? '_blank' : undefined} rel={isExternal ? 'noopener noreferrer' : undefined}
      onClick={() => {
        fetch(`/api/banners/${banner._id}/click`, { method: 'POST', keepalive: true }).catch(() => {});
        trackSelection();
      }}
      className={`pointer-events-auto inline-flex w-fit max-w-full items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-sm ${CTA_STYLE[banner.ctaStyle || ''] || CTA_STYLE.primary}`}>
      {banner.ctaText}
      <PiArrowRightBold className="size-3.5 shrink-0" aria-hidden />
    </Link>
  );

  return (
    <div className={className}>
      <div ref={surface} className="relative isolate overflow-hidden rounded-xl"
        style={{
          aspectRatio: strip ? undefined : variant === 'sidebar' ? '3/4' : ASPECT[placement] || '21/9',
          backgroundColor: banner.backgroundColor || '#1A1A2E',
        }}>
        <BannerArtwork banner={banner}
          className={`absolute inset-0 h-full w-full ${artworkFit}`} />
        {hasMedia && (banner.overlayOpacity ?? 0) > 0 && (
          <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: banner.overlayOpacity! / 100 }} aria-hidden />
        )}
        <BannerClickLayer banner={banner} ariaLabel={banner.title || 'Open promotion'} onClick={trackSelection} />

        <div className={`pointer-events-none z-10 flex ${strip
          ? 'relative min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6'
          : `absolute inset-0 flex-col ${position} ${variant === 'sidebar' ? 'p-3 md:p-4' : 'p-3 sm:p-6 lg:p-8'}`}`}>
          <div className={`min-w-0 max-w-md space-y-1 break-words drop-shadow-md ${alignment}`} style={{ color: textColor }}>
            {banner.subtitle && <p className="text-xs font-medium sm:text-sm">{banner.subtitle}</p>}
            {banner.title && <h2 className={variant === 'hero' ? 'font-bold leading-tight sm:text-2xl md:text-3xl' : 'font-bold leading-tight sm:text-lg'}>{banner.title}</h2>}
            {banner.description && variant === 'hero' && <p className="hidden text-sm sm:block">{banner.description}</p>}
            {!strip && cta && <div className="pt-1 sm:pt-2">{cta}</div>}
          </div>
          {strip && cta}
        </div>
      </div>
    </div>
  );
}
