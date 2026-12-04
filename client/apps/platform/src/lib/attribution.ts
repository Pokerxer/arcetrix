'use client';

// Attribution capture. Runs on EVERY page, because a real purchase journey is
// multi-page: someone lands on /?gclid=… , browses to /product/x, and buys at
// /checkout. Capturing only at checkout — which is what lib/utm.ts effectively
// did — records nothing, because /checkout never carries the parameters.
//
// This module deliberately holds no validation logic beyond "is it a non-empty
// string": precedence, format and expiry are enforced server-side in
// server/services/attribution.helpers.js, where there is a test runner.

import { hasConsent } from './consent';

const STORAGE_KEY = 'dh_attribution_v1';

// Google's conversion window. A stored click older than this is worthless.
const WINDOW_DAYS = 90;

const CLICK_ID_TYPES = ['gclid', 'wbraid', 'gbraid'] as const;
type ClickIdType = (typeof CLICK_ID_TYPES)[number];

interface StoredAttribution {
  clickId: string;
  clickIdType: ClickIdType | '';
  clickIdAt: string;      // ISO
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  ts: number;             // last write, epoch ms
}

export type Attribution = Omit<StoredAttribution, 'ts'>;

const EMPTY: Attribution = {
  clickId: '', clickIdType: '', clickIdAt: '',
  utmSource: '', utmMedium: '', utmCampaign: '',
};

function read(): StoredAttribution | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredAttribution) : null;
  } catch {
    return null;
  }
}

function write(value: StoredAttribution): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode, quota) — attribution is best-effort */
  }
}

function isExpired(iso: string): boolean {
  if (!iso) return true;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return true;
  return Date.now() - t > WINDOW_DAYS * 86_400_000;
}

/**
 * Read the current URL and persist any attribution it carries.
 * Idempotent and cheap; call it on every page view.
 *
 * A click id is an advertising identifier, so it is gated on MARKETING
 * consent, not analytics consent. Visitors who decline marketing cookies are
 * simply not attributable — that is the correct outcome, and it means Google
 * will under-count conversions relative to true sales.
 */
export function captureAttribution(): void {
  if (typeof window === 'undefined') return;
  if (!hasConsent('marketing')) return;

  const p = new URLSearchParams(window.location.search);
  const prev = read();
  const prevClickValid = !!prev && !isExpired(prev.clickIdAt);

  let clickId = prevClickValid ? prev!.clickId : '';
  let clickIdType: ClickIdType | '' = prevClickValid ? prev!.clickIdType : '';
  let clickIdAt = prevClickValid ? prev!.clickIdAt : '';

  // A fresh click always supersedes a stored one — Google attributes to the
  // most recent click. gclid outranks the iOS variants.
  for (const type of CLICK_ID_TYPES) {
    const found = (p.get(type) || '').trim();
    if (found) {
      clickId = found;
      clickIdType = type;
      clickIdAt = new Date().toISOString();
      break;
    }
  }

  const next: StoredAttribution = {
    clickId,
    clickIdType,
    clickIdAt,
    utmSource:   (p.get('utm_source')   || '').trim() || prev?.utmSource   || '',
    utmMedium:   (p.get('utm_medium')   || '').trim() || prev?.utmMedium   || '',
    utmCampaign: (p.get('utm_campaign') || '').trim() || prev?.utmCampaign || '',
    ts: Date.now(),
  };

  write(next);
}

/** Everything we know about how this visitor arrived. Never throws. */
export function readAttribution(): Attribution {
  if (typeof window === 'undefined') return { ...EMPTY };
  if (!hasConsent('marketing')) return { ...EMPTY };

  const stored = read();
  if (!stored) return { ...EMPTY };

  const clickValid = !!stored.clickId && !isExpired(stored.clickIdAt);

  return {
    clickId:     clickValid ? stored.clickId : '',
    clickIdType: clickValid ? stored.clickIdType : '',
    clickIdAt:   clickValid ? stored.clickIdAt : '',
    utmSource:   stored.utmSource   || '',
    utmMedium:   stored.utmMedium   || '',
    utmCampaign: stored.utmCampaign || '',
  };
}
