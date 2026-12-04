import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

import { isPromotionLive, mergePromotions, promotionCtaText, promotionEyebrow, promotionLabel, type Promotion } from './promotions-data';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const banner = (over: Partial<Promotion> = {}): Promotion => ({ _id: 'a', slug: 'a', status: 'active', isActive: true, ...over });

describe('isPromotionLive', () => {
  it('keeps an active banner with no dates', () => {
    expect(isPromotionLive(banner(), NOW)).toBe(true);
  });
  it('drops switched-off, draft, paused and expired banners', () => {
    expect(isPromotionLive(banner({ isActive: false }), NOW)).toBe(false);
    expect(isPromotionLive(banner({ status: 'draft' }), NOW)).toBe(false);
    expect(isPromotionLive(banner({ status: 'paused' }), NOW)).toBe(false);
    expect(isPromotionLive(banner({ status: 'expired' }), NOW)).toBe(false);
  });
  it('honours the date window even when scheduling is off', () => {
    expect(isPromotionLive(banner({ endDate: '2026-12-03T23:59:59Z' }), NOW)).toBe(false);
    expect(isPromotionLive(banner({ startDate: '2026-12-05T00:00:00Z' }), NOW)).toBe(false);
    expect(isPromotionLive(banner({ startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-31T00:00:00Z' }), NOW)).toBe(true);
  });
  it('needs a passed start date for a scheduled banner', () => {
    expect(isPromotionLive(banner({ status: 'scheduled' }), NOW)).toBe(false);
    expect(isPromotionLive(banner({ status: 'scheduled', startDate: '2026-12-01T00:00:00Z' }), NOW)).toBe(true);
  });
});

describe('mergePromotions', () => {
  it('dedupes by _id, drops ended promotions and sorts by priority then order', () => {
    const merged = mergePromotions([
      [banner({ _id: 'low', priority: 'low' }), banner({ _id: 'old', endDate: '2020-01-01T00:00:00Z' })],
      [banner({ _id: 'urgent2', priority: 'urgent', displayOrder: 2 }), banner({ _id: 'urgent1', priority: 'urgent', displayOrder: 1 })],
      [banner({ _id: 'low', priority: 'low' })],
    ]);
    expect(merged.map(b => b._id)).toEqual(['urgent1', 'urgent2', 'low']);
  });
});

describe('promotionLabel', () => {
  it('prefers the page headline, then title, alt and link-derived names', () => {
    expect(promotionLabel(banner({ pageTitle: 'Blue Label Reward', title: 'Overlay' }))).toBe('Blue Label Reward');
    expect(promotionLabel(banner({ title: 'Overlay' }))).toBe('Overlay');
    expect(promotionLabel(banner({ ctaLink: '/brands/kopke' }))).toBe('Kopke offer');
    expect(promotionLabel(banner({ ctaLink: '/product/la-fiole' }))).toBe('La Fiole');
    expect(promotionLabel(banner({ ctaLink: '/search-result?query=x' }))).toBe('DrinksHarbour offer');
  });
});

describe('promotionCtaText / promotionEyebrow', () => {
  it('reads the destination from ctaLink when the admin left the button text empty', () => {
    expect(promotionCtaText(banner({ ctaLink: '/brands/kopke' }))).toBe('Shop Kopke');
    expect(promotionCtaText(banner({ ctaLink: '/shop?brand=Drumshanbo' }))).toBe('Shop Drumshanbo');
    expect(promotionCtaText(banner({ ctaLink: '/product/la-fiole' }))).toBe('View the bottle');
    expect(promotionCtaText(banner({ ctaLink: '/search-result?query=ciroc%20baileys' }))).toBe('Shop qualifying bottles');
    expect(promotionCtaText(banner({ ctaLink: '/shop', ctaText: 'Grab the deal' }))).toBe('Grab the deal');
    expect(promotionEyebrow(banner({ ctaLink: '/brands/laphroaig' }))).toBe('Laphroaig offer');
    expect(promotionEyebrow(banner({ ctaLink: '/search-result?query=x' }))).toBe('Multi-brand offer');
    expect(promotionEyebrow(banner({ ctaLink: 'https://example.com', linkType: 'external' }))).toBe('Promotion');
  });
});
