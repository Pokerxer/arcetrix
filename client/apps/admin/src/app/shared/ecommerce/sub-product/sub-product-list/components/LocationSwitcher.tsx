'use client';

import { useEffect, useState } from 'react';
import { warehouseService } from '@/services/warehouse.service';

type Location = { _id: string; name: string };

/**
 * Chooses which location's stock the Sub-products table shows ('' = all).
 * The catalogue stays whole; only the stock figures change (server ?stockAt=).
 */
export default function LocationSwitcher({
  token,
  value,
  onChange,
}: {
  token: string | undefined;
  value: string;
  onChange: (warehouseId: string) => void;
}) {
  const [locations, setLocations] = useState<Location[] | null>(null);

  useEffect(() => {
    if (!token) return;
    let live = true;
    warehouseService
      .getWarehouses(token, { isActive: true })
      .then((res) => live && setLocations((res?.data ?? []) as Location[]))
      .catch(() => live && setLocations([]));
    return () => { live = false; };
  }, [token]);

  // A remembered location that was removed or deactivated falls back to all.
  useEffect(() => {
    if (locations && value && !locations.some((l) => String(l._id) === value)) onChange('');
  }, [locations, value, onChange]);

  if (!locations || locations.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
      <span className="sr-only">Stock location</span>
      <select
        aria-label="Stock location"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 hover:border-gray-300 focus:border-gray-400 focus:outline-none"
      >
        <option value="">All locations</option>
        {locations.map((l) => (
          <option key={String(l._id)} value={String(l._id)}>{l.name}</option>
        ))}
      </select>
    </label>
  );
}
