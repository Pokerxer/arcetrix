'use client';

import { useEffect } from 'react';
import useAnalyticsTracker from '@/hooks/useAnalyticsTracker';
import { installWhatsAppClickTracking } from '@/lib/whatsappClickTracking';

export default function AnalyticsTracker() {
  useAnalyticsTracker();
  useEffect(() => installWhatsAppClickTracking(), []);
  return null;
}
