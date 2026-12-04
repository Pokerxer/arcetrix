'use client';

// ─── Cookie consent storage ───────────────────────────────────────────────────
// Single source of truth for the consent record. The banner
// (components/legal/CookieConsent.tsx) writes it; analytics/pixel helpers read
// it. Keep the key here so readers and writers can never drift apart.

export const COOKIE_SETTINGS_EVENT = 'dh:open-cookie-settings';
export const CONSENT_CHANGE_EVENT = 'dh:cookie-consent';
export const CONSENT_STORAGE_KEY = 'dh_cookie_consent_v1';
export const SHOP_INTERESTS_STORAGE_KEY = 'dh_shop_interests_v1';

export interface CookieConsent {
  essential: true;
  preference: boolean;
  analytics: boolean;
  marketing: boolean;
  ts: number;
}

// Read the stored consent record (or null if the visitor hasn't chosen yet).
export function readConsent(): CookieConsent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return value?.essential === true &&
      typeof value.preference === 'boolean' &&
      typeof value.analytics === 'boolean' &&
      typeof value.marketing === 'boolean' &&
      Number.isFinite(value.ts)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function writeConsent(consent: CookieConsent): boolean {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(consent));
  } catch {
    return false;
  }
  if (!consent.preference) {
    try { localStorage.removeItem(SHOP_INTERESTS_STORAGE_KEY); } catch { /* storage unavailable */ }
  }
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: consent }));
  return true;
}

// Whether the visitor has granted consent for an optional cookie category.
export function hasConsent(category: 'preference' | 'analytics' | 'marketing'): boolean {
  const c = readConsent();
  return !!c && c[category] === true;
}
