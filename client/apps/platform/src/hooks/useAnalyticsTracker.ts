'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { hasConsent } from '@/lib/consent';
import { captureAttribution, readAttribution } from '@/lib/attribution';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

// ── Module-level dedup state ──────────────────────────────────────────────────
// Persists across remounts of the same component within the same page session.
// Prevents the track/duration/track loop caused by rapid remounts.

const MIN_TRACK_INTERVAL_MS = 5_000;   // don't re-fire pageview for the same path < 5s
const MIN_DURATION_SECONDS  = 2;       // ignore durations shorter than 2s (spurious cleanups)

const lastTracked: Map<string, number> = new Map(); // path → timestamp of last pageview fire

// ── Helpers ───────────────────────────────────────────────────────────────────

function generateSessionId(): string { return crypto.randomUUID(); }

function getOrCreateSessionId(): string {
  const existing = sessionStorage.getItem('dh_session_id');
  if (existing) return existing;
  const id = generateSessionId();
  sessionStorage.setItem('dh_session_id', id);
  return id;
}

function checkIsNewUser(): boolean {
  const visited = localStorage.getItem('dh_first_visit');
  if (!visited) { localStorage.setItem('dh_first_visit', new Date().toISOString()); return true; }
  return false;
}

function checkIsFirstInSession(): boolean {
  const started = sessionStorage.getItem('dh_session_started');
  if (!started) { sessionStorage.setItem('dh_session_started', '1'); return true; }
  return false;
}

function incrementPageViewCount(): number {
  const current = parseInt(sessionStorage.getItem('dh_pv_count') || '0', 10);
  const next = current + 1;
  sessionStorage.setItem('dh_pv_count', String(next));
  return next;
}

function detectDevice(): 'mobile' | 'tablet' | 'desktop' {
  const ua = navigator.userAgent;
  if (/iPad/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) return 'tablet';
  if (/Mobile|Android|iPhone|iPod/.test(ua)) return 'mobile';
  return 'desktop';
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export default function useAnalyticsTracker(): void {
  const pathname         = usePathname();
  const startTimeRef     = useRef<number>(Date.now());
  const currentPageRef   = useRef<string>(pathname);
  const sessionIdRef     = useRef<string>('');
  const trackedThisMount = useRef<boolean>(false);

  // ── Consent gate ──────────────────────────────────────────────────────────
  // Analytics is an optional cookie category: only track once the visitor has
  // granted analytics consent. Re-checks when they change their choice.
  const [analyticsAllowed, setAnalyticsAllowed] = useState(false);
  const [marketingAllowed, setMarketingAllowed] = useState(false);

  useEffect(() => {
    const sync = () => {
      setAnalyticsAllowed(hasConsent('analytics'));
      setMarketingAllowed(hasConsent('marketing'));
    };
    sync();
    window.addEventListener('dh:cookie-consent', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('dh:cookie-consent', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // ── Attribution capture ───────────────────────────────────────────────────
  // Deliberately its OWN effect, and deliberately NOT behind `analyticsAllowed`.
  // The two consent categories are independent toggles in the banner, so
  // "marketing yes, analytics no" is a state a visitor can actually choose —
  // and it is precisely the state in which a click id MUST still be captured.
  // Capturing from inside the pageview effect silently lost those clicks.
  //
  // Runs on `marketingAllowed` as well as `pathname` because the banner is
  // shown ON the ad landing page: consent is granted a moment AFTER the first
  // render, while `?gclid=` is still in the URL. Without that dependency the
  // capture never re-runs and the click id is lost on the very first visit,
  // which is the only visit that carries it.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!marketingAllowed) return;
    captureAttribution();
  }, [pathname, marketingAllowed]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!analyticsAllowed) return; // no analytics consent → do not track

    const now = Date.now();
    const lastFire = lastTracked.get(pathname) ?? 0;

    // Dedup: skip if we already tracked this path within MIN_TRACK_INTERVAL_MS.
    // This stops the mount → cleanup → remount → cleanup → … loop cold.
    if (now - lastFire < MIN_TRACK_INTERVAL_MS) {
      // Still reset the timer so duration is measured from now
      startTimeRef.current = now;
      currentPageRef.current = pathname;
      return;
    }

    lastTracked.set(pathname, now);
    trackedThisMount.current = true;

    const sessionId = getOrCreateSessionId();
    sessionIdRef.current = sessionId;
    startTimeRef.current = now;
    currentPageRef.current = pathname;

    // Capture already ran in its own effect above (gated on MARKETING consent,
    // independently of the analytics consent gating this one). Read-only here.
    const { utmSource, utmMedium, utmCampaign, clickId, clickIdType, clickIdAt } = readAttribution();

    fetch(`${API_URL}/api/analytics/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        sessionId,
        page: pathname,
        title: document.title,
        referrer: document.referrer,
        device: detectDevice(),
        isNewUser: checkIsNewUser(),
        isFirstInSession: checkIsFirstInSession(),
        pageViewsInSession: incrementPageViewCount(),
        ...(utmSource   && { utmSource }),
        ...(utmMedium   && { utmMedium }),
        ...(utmCampaign && { utmCampaign }),
        ...(clickId     && { clickId, clickIdType, clickIdAt }),
      }),
    }).catch(() => {});

    function sendDuration() {
      // Don't fire for spurious cleanups (remounts < MIN_DURATION_SECONDS)
      const duration = Math.round((Date.now() - startTimeRef.current) / 1000);
      if (duration < MIN_DURATION_SECONDS) return;

      const body = JSON.stringify({
        sessionId: sessionIdRef.current,
        page: currentPageRef.current,
        duration,
      });

      const sent = navigator.sendBeacon(
        `${API_URL}/api/analytics/track/duration`,
        new Blob([body], { type: 'application/json' }),
      );

      if (!sent) {
        fetch(`${API_URL}/api/analytics/track/duration`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body,
        }).catch(() => {});
      }
    }

    window.addEventListener('beforeunload', sendDuration);
    return () => {
      window.removeEventListener('beforeunload', sendDuration);
      sendDuration(); // SPA navigation or unmount
    };
  }, [pathname, analyticsAllowed]);
}
