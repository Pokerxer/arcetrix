'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchLocationSummary, type LocationSummary } from '@/services/location-summary.service';

// Per-location registers / staff / units. A failure leaves the map empty so
// cards and tabs degrade to "—" rather than blocking the page.
export function useLocationSummary(token: string) {
  const [byId, setById] = useState<Map<string, LocationSummary>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    if (!token) return;
    try {
      const rows = await fetchLocationSummary(token);
      setById(new Map(rows.map(row => [row.warehouse, row])));
    } catch {
      setById(new Map());
    } finally {
      setLoaded(true);
    }
  }, [token]);
  useEffect(() => { void reload(); }, [reload]);
  return { byId, loaded, reload };
}
