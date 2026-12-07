'use client';

// app/shared/warehouses/settings-warehouse-managers.tsx
//
// Settings → Warehouses → Managers. Pick a location, tick the staff who manage
// it (they can send and receive its stock transfers), save. Saving goes
// straight to PATCH /api/warehouses/:id/managers per location — it is NOT part
// of the settings page's Save/Discard bar. Moved here from the warehouse
// detail page, which now shows stock only.

import { useEffect, useMemo, useState } from 'react';
import { PiUsers } from 'react-icons/pi';
import type { Warehouse } from '@/services/warehouse.service';
import ManagersPanel from './managers-panel';

export default function SettingsWarehouseManagers({
  warehouses,
  token,
  query = '',
}: {
  warehouses: Warehouse[];
  token: string;
  /** Live sidebar search text - hides the card when it does not match. */
  query?: string;
}) {
  // Saved manager lists, keyed by location, so switching away and back shows
  // what was just saved rather than the list fetched when the page loaded.
  const [saved, setSaved] = useState<Record<string, Warehouse>>({});
  const [selectedId, setSelectedId] = useState('');

  const sorted = useMemo(
    () => [...warehouses].sort((a, b) => a.name.localeCompare(b.name)),
    [warehouses]
  );

  useEffect(() => {
    if (!selectedId && sorted.length > 0) setSelectedId(sorted[0]._id);
  }, [selectedId, sorted]);

  const q = query.trim().toLowerCase();
  if (q && !'managers staff warehouse manager transfers location'.includes(q)) {
    return null;
  }

  const current = selectedId
    ? saved[selectedId] ?? sorted.find((w) => w._id === selectedId)
    : undefined;

  return (
    <div
      id="wh_managers"
      className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
    >
      <div className="flex items-center gap-3 border-b border-gray-100 px-6 py-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#b20202]/10 text-[#b20202]">
          <PiUsers size={16} />
        </span>
        <h3 className="text-sm font-semibold text-gray-800">Managers</h3>
        <span className="ml-auto text-xs text-gray-400">Saved per location</span>
      </div>
      <div className="space-y-3 px-6 py-4">
        {sorted.length === 0 ? (
          <p className="text-sm text-gray-500">No active locations yet.</p>
        ) : (
          <>
            <label className="block">
              <span className="text-[13.5px] text-gray-800">Location</span>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-[#b20202] focus:outline-none focus:ring-2 focus:ring-[#b20202]/20"
              >
                {sorted.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.name}
                    {w.code ? ` (${w.code})` : ''}
                  </option>
                ))}
              </select>
            </label>
            {current && (
              <ManagersPanel
                key={current._id}
                embedded
                warehouse={current}
                token={token}
                onChanged={(updated) => {
                  if (updated?._id) {
                    setSaved((prev) => ({ ...prev, [updated._id]: updated }));
                  }
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
