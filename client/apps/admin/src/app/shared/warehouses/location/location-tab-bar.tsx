'use client';

import type { LocationTabKey } from './location-tabs';

export default function LocationTabBar({ tabs, active, onChange }: {
  tabs: { key: LocationTabKey; label: string }[];
  active: LocationTabKey;
  onChange: (key: LocationTabKey) => void;
}) {
  return (
    <div role="tablist" aria-label="Location sections" className="flex gap-1 overflow-x-auto border-b border-gray-200">
      {tabs.map(tab => (
        <button key={tab.key} type="button" role="tab" aria-selected={tab.key === active}
          onClick={() => onChange(tab.key)}
          className={`shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            tab.key === active ? 'border-[#b20202] text-[#b20202]' : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
