'use client';

import { useEffect, useRef } from 'react';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { useOptionalConsent } from '@/hooks/useOptionalConsent';
import GoogleAnalytics from './GoogleAnalytics';
import GoogleAdSense from './GoogleAdSense';
import SocialPixels from './SocialPixels';

export default function TrackingScripts() {
  const { analytics, marketing } = useOptionalConsent();
  const previous = useRef({ analytics: false, marketing: false });

  useEffect(() => {
    const marketingWithdrawn = previous.current.marketing && !marketing;
    const withdrawn = (previous.current.analytics && !analytics) || marketingWithdrawn;
    if (marketingWithdrawn) window.ttq?.revokeConsent?.();
    previous.current = { analytics, marketing };

    // Removing a script element cannot stop a vendor SDK already in memory.
    // Reload with the saved choices so withdrawn SDKs are absent.
    if (withdrawn) window.location.reload();
  }, [analytics, marketing]);

  return (
    <>
      {analytics && (
        <>
          <GoogleAnalytics marketing={marketing} />
          <Analytics />
          <SpeedInsights />
        </>
      )}
      {marketing && (
        <>
          <SocialPixels />
          <GoogleAdSense />
        </>
      )}
    </>
  );
}
