'use client';

import { useSyncExternalStore } from 'react';
import { CONSENT_CHANGE_EVENT, CONSENT_STORAGE_KEY, readConsent } from '@/lib/consent';

const ANALYTICS = 1;
const MARKETING = 2;

function snapshot() {
  const consent = readConsent();
  return (consent?.analytics ? ANALYTICS : 0) | (consent?.marketing ? MARKETING : 0);
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CONSENT_STORAGE_KEY) notify();
  };
  window.addEventListener(CONSENT_CHANGE_EVENT, notify);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, notify);
    window.removeEventListener('storage', onStorage);
  };
}

export function useOptionalConsent() {
  const value = useSyncExternalStore(subscribe, snapshot, () => 0);
  return { analytics: Boolean(value & ANALYTICS), marketing: Boolean(value & MARKETING) };
}
