import { cache } from 'react';
import { headers } from 'next/headers';
import { API_URL } from '@/lib/api';
import { bannerPlacementPath, bannerUpstreamHeaders } from '@/lib/banner-request';

/**
 * Data for /promotions and /promotions/[slug].
 *
 * There is no public list-all or by-slug banner endpoint, so both pages read
 * the existing public placement feed once per placement with
 * `type=promotional`, then merge and dedupe by `_id`. Tenant context comes
 * from the request host via middleware's `x-tenant-slug` (bannerUpstreamHeaders).
 * Placements mirror server/models/Banner.js.
 */
export const PROMOTION_PLACEMENTS = [
  'home_hero', 'home_secondary', 'shop', 'category_top', 'product_page',
  'checkout', 'sidebar', 'footer', 'popup', 'header',
] as const;

/** The server caps a placement feed at 100. */
const PER_PLACEMENT_LIMIT = 100;
const PRIORITY_WEIGHT: Record<string, number> = { low: 1, medium: 2, high: 3, urgent: 4 };

export interface Promotion {
  _id: string;
  slug?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  type?: string;
  placement?: string;
  ctaText?: string;
  ctaLink?: string | null;
  linkType?: string;
  imageClickable?: boolean;
  image?: { url?: string; alt?: string };
  mobileImage?: { url?: string; alt?: string };
  priority?: string;
  priorityWeight?: number;
  displayOrder?: number;
  startDate?: string | null;
  endDate?: string | null;
  isActive?: boolean;
  status?: string;
  updatedAt?: string;
  /** Landing-page copy (admin "Promotion page & SEO"); never overlaid on the banner. */
  pageTitle?: string;
  pageDescription?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
}

function time(value?: string | null) {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
}

/**
 * Strictly live: switched on, status active (or a scheduled banner whose start
 * has passed), and inside its start/end window. The feed already filters, but
 * it ignores the dates when `isScheduled` is off; an ended promotion must not
 * keep a public page.
 */
export function isPromotionLive(banner: Promotion, now = Date.now()): boolean {
  if (banner.isActive === false) return false;
  if (banner.status && banner.status !== 'active' && banner.status !== 'scheduled') return false;
  const start = time(banner.startDate);
  const end = time(banner.endDate);
  if (banner.status === 'scheduled' && start === null) return false;
  if (start !== null && start > now) return false;
  if (end !== null && end < now) return false;
  return true;
}

function weight(banner: Promotion) {
  return banner.priorityWeight ?? PRIORITY_WEIGHT[banner.priority || ''] ?? 2;
}

/** Highest priority first, then the admin's display order. */
export function sortPromotions(banners: Promotion[]): Promotion[] {
  return [...banners].sort((a, b) => weight(b) - weight(a) || (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
}

/** Live banners only; keeps the first copy of each `_id` (a banner appears once per placement anyway). */
export function mergePromotions(lists: Promotion[][]): Promotion[] {
  const seen = new Map<string, Promotion>();
  const now = Date.now();
  for (const banner of lists.flat()) {
    if (banner?._id && !seen.has(banner._id) && isPromotionLive(banner, now)) seen.set(banner._id, banner);
  }
  return sortPromotions([...seen.values()]);
}

/**
 * Same rule as isImageClickable in components/Banner/banner-link.tsx. That file
 * is 'use client', so its plain functions cannot be called from a server page.
 */
export function promotionIsClickable(banner: Pick<Promotion, 'ctaLink' | 'imageClickable'>): boolean {
  return Boolean(banner.ctaLink && banner.ctaLink !== '#') && banner.imageClickable !== false;
}

function titleCase(slug: string) {
  return slug.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
}

export interface PromotionDestination {
  kind: 'brand' | 'product' | 'category' | 'collection' | 'search' | 'shop' | 'external' | 'other';
  /** Human name for brand/product/category destinations, when the link carries one. */
  name?: string;
}

/** What the banner links to, read from ctaLink — drives the eyebrow and default CTA. */
export function promotionDestination(banner: Pick<Promotion, 'ctaLink' | 'linkType'>): PromotionDestination {
  const link = banner.ctaLink || '';
  if (!link || link === '#') return { kind: 'other' };
  if (banner.linkType === 'external' || /^https?:/i.test(link)) return { kind: 'external' };
  const path = link.match(/^\/(brands|product|category|categories|collections)\/([^/?#]+)/);
  if (path) {
    const name = titleCase(decodeURIComponent(path[2]));
    const kind = path[1] === 'brands' ? 'brand' : path[1] === 'product' ? 'product' : path[1] === 'collections' ? 'collection' : 'category';
    return { kind, name };
  }
  const brand = link.match(/[?&]brand=([^&#]+)/);
  if (brand) return { kind: 'brand', name: titleCase(decodeURIComponent(brand[1].replace(/\+/g, ' '))) };
  if (/^\/search(-result)?\b/.test(link) || /[?&](query|search|q)=/.test(link)) return { kind: 'search' };
  if (/^\/shop\b/.test(link)) return { kind: 'shop' };
  return { kind: 'other' };
}

/** Button text when the admin left ctaText empty. */
export function promotionCtaText(banner: Pick<Promotion, 'ctaText' | 'ctaLink' | 'linkType'>): string {
  if (banner.ctaText?.trim()) return banner.ctaText.trim();
  const { kind, name } = promotionDestination(banner);
  if (kind === 'brand' && name) return `Shop ${name}`;
  if (kind === 'product') return 'View the bottle';
  if (kind === 'category' && name) return `Shop ${name}`;
  if (kind === 'search') return 'Shop qualifying bottles';
  return 'Shop the offer';
}

/** Small label above the headline. */
export function promotionEyebrow(banner: Pick<Promotion, 'ctaLink' | 'linkType'>): string {
  const { kind, name } = promotionDestination(banner);
  if (kind === 'brand' && name) return `${name} offer`;
  if (kind === 'product') return 'Featured bottle';
  if (kind === 'category' && name) return `${name} offer`;
  if (kind === 'search') return 'Multi-brand offer';
  return 'Promotion';
}

/** Page headline first; image-only banners fall back to the image alt or their destination. */
export function promotionLabel(banner: Promotion): string {
  if (banner.pageTitle?.trim()) return banner.pageTitle.trim();
  if (banner.title?.trim()) return banner.title.trim();
  if (banner.image?.alt?.trim()) return banner.image.alt.trim();
  const link = banner.ctaLink || '';
  const match = link.match(/^\/(brands|product|category|categories|collections)\/([^/?#]+)/);
  if (match) return match[1] === 'brands' ? `${titleCase(decodeURIComponent(match[2]))} offer` : titleCase(decodeURIComponent(match[2]));
  const brand = link.match(/[?&]brand=([^&#]+)/);
  if (brand) return `${titleCase(decodeURIComponent(brand[1]))} offer`;
  return 'DrinksHarbour offer';
}

export interface PromotionFeed { promotions: Promotion[]; /** false when any placement request failed or timed out */ complete: boolean }

/** One request per placement; a failed placement is recorded, never thrown. */
export const getPromotionFeed = cache(async (): Promise<PromotionFeed> => {
  const upstream = bannerUpstreamHeaders(await headers(), true);
  const results = await Promise.all(PROMOTION_PLACEMENTS.map(async (placement): Promise<Promotion[] | null> => {
    try {
      const path = `${bannerPlacementPath(placement, PER_PLACEMENT_LIMIT)}&type=promotional`;
      const response = await fetch(`${API_URL}${path}`, {
        cache: 'no-store', headers: upstream, signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return null;
      const data = await response.json();
      return data?.success && Array.isArray(data.data) ? (data.data as Promotion[]) : null;
    } catch { return null; }
  }));
  return {
    promotions: mergePromotions(results.map(list => list ?? [])),
    complete: results.every(list => list !== null),
  };
});

/** Grid: feed failures degrade to whatever loaded (or the empty state), never a 500. */
export async function getPromotions(): Promise<Promotion[]> {
  return (await getPromotionFeed()).promotions;
}

/**
 * Detail: `null` only when the feed answered in full and no banner has this
 * slug. If a placement failed, throw instead, so a slow API is a retryable
 * error and not a false 404 that crawlers would drop.
 */
export async function getPromotionBySlug(slug: string): Promise<Promotion | null> {
  const { promotions, complete } = await getPromotionFeed();
  const found = promotions.find(banner => banner.slug === slug);
  if (found) return found;
  if (!complete) throw new Error(`Promotion feed incomplete; cannot resolve "${slug}"`);
  return null;
}
