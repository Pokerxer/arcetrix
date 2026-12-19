'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import type { SignupMarket } from '../market';

/** Country the business trades in. Rendered only when more than Nigeria is open. */
export function MarketPicker({
  markets,
  value,
  onChange,
}: {
  markets: SignupMarket[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset className="mb-6">
      <legend className="text-sm font-semibold text-gray-700 mb-2">Where does your business trade?</legend>
      <div className="grid sm:grid-cols-2 gap-2">
        {markets.map((m) => {
          const selected = value === m.id;
          return (
            <label
              key={m.id}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-all ${
                selected ? 'border-red-300 bg-red-50 ring-1 ring-red-200' : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                name="market"
                value={m.id}
                checked={selected}
                onChange={() => onChange(m.id)}
                className="accent-red-700"
              />
              <Icon.PiGlobeHemisphereWestBold size={16} className={selected ? 'text-red-700' : 'text-gray-400'} />
              <span className="text-sm font-semibold text-gray-900">{m.name}</span>
              <span className="ml-auto text-[11px] font-semibold text-gray-400">{m.currency}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
