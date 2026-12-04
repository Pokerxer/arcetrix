'use client';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    twq?: (...args: unknown[]) => void;
  }
}

import { hasConsent } from './consent';
import { startTikTokPixel } from './tiktokPixel';

// Social pixels have no Consent Mode equivalent — they set identifiers as soon
// as they fire, so they stay gated on explicit marketing consent.
function canTrackMarketing(): boolean {
  if (typeof window === 'undefined') return false;
  return hasConsent('marketing');
}

export function firePixelEvent(pixel: 'meta' | 'tiktok' | 'twitter', event: string, params?: Record<string, unknown>): void {
  if (!canTrackMarketing()) return;
  if (typeof window === 'undefined') return;

  switch (pixel) {
    case 'meta':
      if (window.fbq) {
        window.fbq('track', event, params);
      }
      break;
    case 'tiktok':
      startTikTokPixel()?.track?.(event, params);
      break;
    case 'twitter':
      if (window.twq) {
        window.twq('event', event, params);
      }
      break;
  }
}

export function fireAllPixels(event: string, params?: Record<string, unknown>): void {
  firePixelEvent('meta', event, params);
  firePixelEvent('tiktok', event, params);
  firePixelEvent('twitter', event, params);
}

type Purchase = {
  orderId: string;
  value: number;
  currency: string;
  content_ids: string[];
  contents: Array<{ id: string; quantity: number }>;
};

const trackedTikTokOrders = new Set<string>();

export function firePurchase({ orderId, ...params }: Purchase): void {
  firePixelEvent('meta', 'Purchase', params);
  firePixelEvent('twitter', 'Purchase', params);

  const tiktok = startTikTokPixel();
  if (!tiktok?.track || trackedTikTokOrders.has(orderId)) return;
  const storageKey = `dh:tiktok-purchase:${orderId}`;
  try {
    if (sessionStorage.getItem(storageKey)) return;
  } catch { /* storage unavailable */ }

  tiktok.track('Purchase', {
    value: params.value,
    currency: params.currency,
    content_type: 'product',
    contents: params.contents.filter(item => item.id).map(({ id, quantity }) => ({ content_id: id, quantity })),
  });
  trackedTikTokOrders.add(orderId);
  try { sessionStorage.setItem(storageKey, '1'); } catch { /* storage unavailable */ }
}

export function fireAddToCart({ quantity = 1, ...params }: {
  value: number;
  currency: string;
  content_ids: string[];
  content_name?: string;
  content_type?: string;
  quantity?: number;
}): void {
  firePixelEvent('meta', 'AddToCart', params);
  firePixelEvent('twitter', 'AddToCart', params);
  firePixelEvent('tiktok', 'AddToCart', {
    value: params.value,
    currency: params.currency,
    content_type: 'product',
    contents: params.content_ids.filter(Boolean).map(content_id => ({ content_id, quantity })),
  });
}

export function fireBeginCheckout(params: { value: number; currency: string; num_items: number }): void {
  fireAllPixels('InitiateCheckout', {
    value: params.value,
    currency: params.currency,
    num_items: params.num_items,
  });
}

export function fireViewContent(params: { content_name: string; content_ids: string[]; content_type?: string; value?: number; currency?: string }): void {
  fireAllPixels('ViewContent', {
    content_name: params.content_name,
    content_ids: params.content_ids,
    content_type: params.content_type,
    value: params.value,
    currency: params.currency,
  });
}
