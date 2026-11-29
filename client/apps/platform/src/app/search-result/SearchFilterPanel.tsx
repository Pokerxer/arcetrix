'use client';
import { useEffect, useState } from 'react';
import type { SearchFilters } from '@/context/search-types';
import type { FilterFacets } from './useFilterOptions';

interface SearchFilterPanelProps {
  open: boolean;
  facets: FilterFacets | null;
  filters: SearchFilters;
  onApply: (patch: Partial<SearchFilters>) => void;
}

export default function SearchFilterPanel({ open, facets, filters, onApply }: SearchFilterPanelProps) {
  const [minPrice, setMinPrice] = useState(filters.minPrice !== undefined ? String(filters.minPrice) : '');
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice !== undefined ? String(filters.maxPrice) : '');

  useEffect(() => {
    setMinPrice(filters.minPrice !== undefined ? String(filters.minPrice) : '');
    setMaxPrice(filters.maxPrice !== undefined ? String(filters.maxPrice) : '');
  }, [filters.minPrice, filters.maxPrice]);

  if (!open) return null;

  const toggle = (key: 'category' | 'brand' | 'origin', value: string) =>
    onApply({ [key]: filters[key] === value ? undefined : value } as Partial<SearchFilters>);

  const applyPrice = () => {
    const min = parseFloat(minPrice);
    const max = parseFloat(maxPrice);
    onApply({
      minPrice: Number.isFinite(min) ? min : undefined,
      maxPrice: Number.isFinite(max) ? max : undefined,
    });
  };

  const chipClass = (selected: boolean) =>
    `rounded-full border px-3.5 py-2 text-sm ${
      selected ? 'border-[#b20202] bg-[#b20202] text-white' : 'border-line text-zinc-700 hover:border-[#b20202]'
    }`;

  return (
    <div className="mt-4 rounded-2xl border border-line p-4 sm:p-6">
      <div className="grid gap-6 sm:grid-cols-3">
        <div>
          <p className="caption1 font-semibold text-zinc-900 mb-3">Category</p>
          <div className="flex flex-wrap gap-2 content-start max-h-44 overflow-y-auto pr-1">
            {(facets?.categories ?? []).map((item) => (
              <button key={item.slug} type="button" onClick={() => toggle('category', item.slug)} className={chipClass(filters.category === item.slug)}>
                {item.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="caption1 font-semibold text-zinc-900 mb-3">Brand</p>
          <div className="flex flex-wrap gap-2 content-start max-h-44 overflow-y-auto pr-1">
            {(facets?.brands ?? []).map((item) => (
              <button key={item.slug} type="button" onClick={() => toggle('brand', item.slug)} className={chipClass(filters.brand === item.slug)}>
                {item.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="caption1 font-semibold text-zinc-900 mb-3">Origin</p>
          <div className="flex flex-wrap gap-2 content-start max-h-44 overflow-y-auto pr-1">
            {(facets?.origins ?? []).map((origin) => (
              <button key={origin} type="button" onClick={() => toggle('origin', origin)} className={chipClass(filters.origin === origin)}>
                {origin}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="search-min-price" className="caption1 text-zinc-600">Min price (₦)</label>
          <input
            id="search-min-price"
            type="number"
            inputMode="numeric"
            min={0}
            className="caption1 h-10 w-32 rounded-xl border border-line px-3"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="search-max-price" className="caption1 text-zinc-600">Max price (₦)</label>
          <input
            id="search-max-price"
            type="number"
            inputMode="numeric"
            min={0}
            className="caption1 h-10 w-32 rounded-xl border border-line px-3"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
        </div>
        <button type="button" onClick={applyPrice} className="button-main h-10 px-5">Apply price</button>
      </div>
    </div>
  );
}
