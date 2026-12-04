'use client';

import { hasConsent } from './consent';

const pixelId = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID ?? 'DC44G7RC77U6OQMIMIMG';
const sdkUrl = 'https://analytics.tiktok.com/i18n/pixel/events.js';
const methods = [
  'page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once',
  'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent',
  'revokeConsent', 'grantConsent',
] as const;

type PixelQueue = unknown[][] & Partial<Record<(typeof methods)[number], (...args: unknown[]) => void>>;

type TikTokPixel = PixelQueue & {
  methods: typeof methods;
  setAndDefer: (queue: PixelQueue, method: (typeof methods)[number]) => void;
  instance: (id: string) => PixelQueue;
  load: (id: string, options?: Record<string, unknown>) => void;
  _i: Record<string, PixelQueue & { _u?: string }>;
  _t: Record<string, number>;
  _o: Record<string, Record<string, unknown>>;
};

declare global {
  interface Window {
    ttq?: TikTokPixel;
    TiktokAnalyticsObject?: string;
  }
}

export function startTikTokPixel() {
  if (typeof window === 'undefined' || !pixelId || !hasConsent('marketing')) return;
  if (!['drinksharbour.com', 'www.drinksharbour.com'].includes(window.location.hostname)) return;
  if (window.ttq?._i?.[pixelId]) return window.ttq;

  // The SDK reads this queue and its per-pixel metadata when events.js loads.
  // Set it up synchronously so an event can be queued before the SDK arrives.
  if (!window.ttq) {
    const queue = [] as unknown as TikTokPixel;
    window.TiktokAnalyticsObject = 'ttq';
    window.ttq = queue;
    queue.methods = methods;
    queue._i = {};
    queue._t = {};
    queue._o = {};
    queue.setAndDefer = (target, method) => {
      target[method] = (...args) => { target.push([method, ...args]); };
    };
    for (const method of methods) queue.setAndDefer(queue, method);
    queue.instance = (id) => {
      const instance = queue._i[id] ?? [];
      for (const method of methods) queue.setAndDefer(instance, method);
      return instance;
    };
    queue.load = (id, options = {}) => {
      queue._i[id] = Object.assign([], { _u: sdkUrl });
      queue._t[id] = Date.now();
      queue._o[id] = options;
      const script = document.createElement('script');
      script.async = true;
      script.src = sdkUrl + '?' + new URLSearchParams({ sdkid: id, lib: 'ttq' });
      document.head.append(script);
    };
  }

  window.ttq.load(pixelId);
  // TikTok handles subsequent App Router URL changes through its own SPA tracking.
  window.ttq.page?.();
  return window.ttq;
}
