'use client';

import React from 'react';
import Slider from 'rc-slider';
import 'rc-slider/assets/index.css';
import * as Icon from 'react-icons/pi';

// Quick price presets — the open-ended one must reach the real catalog max,
// otherwise "₦50k+" silently excludes everything above a hardcoded ceiling.
export function buildPricePresets(catalogMin: number, catalogMax: number) {
  const fixed = [
    { label: 'Under ₦5k', min: 0, max: 5000 },
    { label: '₦5k - ₦10k', min: 5000, max: 10000 },
    { label: '₦10k - ₦20k', min: 10000, max: 20000 },
    { label: '₦20k - ₦50k', min: 20000, max: 50000 },
    { label: '₦50k - ₦200k', min: 50000, max: 200000 },
    { label: '₦200k+', min: 200000, max: catalogMax },
  ];
  // Drop presets entirely outside the catalog range; clamp the rest.
  return fixed
    .filter((p) => p.min < catalogMax && p.max > catalogMin)
    .map((p) => ({ ...p, min: Math.max(p.min, catalogMin), max: Math.min(p.max, catalogMax) }));
}

interface Props {
  priceRange: [number, number];
  onSlide: (values: number | number[]) => void;
  onSlideComplete: (values: number | number[]) => void;
  onPreset: (preset: { label: string; min: number; max: number }) => void;
  onInputChange: (min: number, max: number) => void;
  onClear: () => void;
  bounds: { min: number; max: number };
  isFiltered: boolean;
}

/** Price filter block (presets + slider + inputs), extracted verbatim styling. */
export default function PriceFilterSection({
  priceRange, onSlide, onSlideComplete, onPreset, onInputChange, onClear, bounds, isFiltered,
}: Props) {
  const presets = buildPricePresets(bounds.min, bounds.max);
  return (
    <div className="space-y-4">
      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => {
          const isActive = priceRange[0] === preset.min && priceRange[1] === preset.max;
          return (
            <button
              key={preset.label}
              onClick={() => onPreset(preset)}
              className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-all ${
                isActive
                  ? 'bg-[#b20202] text-white border-[#b20202]'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Slider */}
      <div className="px-1">
        <Slider
          range
          min={bounds.min}
          max={bounds.max}
          value={priceRange}
          onChange={onSlide}
          onChangeComplete={onSlideComplete}
          className="my-4"
          trackStyle={[{ backgroundColor: '#b20202', height: 6 }]}
          railStyle={{ backgroundColor: '#E5E7EB', height: 6 }}
          handleStyle={[
            {
              backgroundColor: '#b20202',
              borderColor: '#b20202',
              opacity: 1,
              width: 20,
              height: 20,
              marginTop: -7,
            },
            {
              backgroundColor: '#b20202',
              borderColor: '#b20202',
              opacity: 1,
              width: 20,
              height: 20,
              marginTop: -7,
            },
          ]}
        />
      </div>

      {/* Price Inputs */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1">
          <label className="text-xs text-gray-500 mb-1 block">Min</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">₦</span>
            <input
              type="number"
              value={priceRange[0]}
              onChange={(e) => {
                const val = parseInt(e.target.value) || bounds.min;
                onInputChange(Math.min(val, priceRange[1] - 1), priceRange[1]);
              }}
              className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#b20202] transition-all"
            />
          </div>
        </div>
        <span className="text-gray-400 mt-5">-</span>
        <div className="flex-1">
          <label className="text-xs text-gray-500 mb-1 block">Max</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">₦</span>
            <input
              type="number"
              value={priceRange[1]}
              onChange={(e) => {
                const val = parseInt(e.target.value) || bounds.max;
                onInputChange(priceRange[0], Math.max(val, priceRange[0] + 1));
              }}
              className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#b20202] transition-all"
            />
          </div>
        </div>
      </div>

      {/* Clear Price */}
      {isFiltered && (
        <button
          onClick={onClear}
          className="w-full py-2 text-sm text-gray-500 hover:text-gray-900 transition-colors flex items-center justify-center gap-2"
        >
          <Icon.PiArrowCounterClockwise size={16} />
          Reset price filter
        </button>
      )}
    </div>
  );
}
