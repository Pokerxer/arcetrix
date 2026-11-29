'use client';
import { PiFunnel } from 'react-icons/pi';

export interface ActiveFilter {
  key: 'category' | 'brand' | 'origin' | 'minPrice' | 'maxPrice';
  label: string;
}

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price_low', label: 'Price: low to high' },
  { value: 'price_high', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest first' },
];

interface SearchFilterBarProps {
  sort?: string;
  inStock: boolean;
  activeFilters: ActiveFilter[];
  panelOpen: boolean;
  onTogglePanel: () => void;
  onSortChange: (sort?: string) => void;
  onInStockChange: (value: boolean) => void;
  onRemoveFilter: (key: ActiveFilter['key']) => void;
  onClearAll: () => void;
}

export default function SearchFilterBar({
  sort, inStock, activeFilters, panelOpen,
  onTogglePanel, onSortChange, onInStockChange, onRemoveFilter, onClearAll,
}: SearchFilterBarProps) {
  const hasFilters = activeFilters.length > 0 || inStock;
  return (
    <div className="flex flex-wrap items-center gap-3 md:pt-10 pt-6">
      <label className="sr-only" htmlFor="search-sort">Sort drinks</label>
      <select
        id="search-sort"
        value={sort ?? 'relevance'}
        onChange={(e) => onSortChange(e.target.value === 'relevance' ? undefined : e.target.value)}
        className="caption1 h-10 rounded-xl border border-line bg-white px-3 pr-8"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-sm text-zinc-700 cursor-pointer select-none">
        <input
          type="checkbox"
          aria-label="In stock only"
          checked={inStock}
          onChange={(e) => onInStockChange(e.target.checked)}
          className="w-4 h-4 accent-[#b20202]"
        />
        In stock only
      </label>
      <button
        type="button"
        onClick={onTogglePanel}
        aria-expanded={panelOpen}
        className="flex items-center gap-2 h-10 px-4 rounded-xl border border-line text-sm text-zinc-700 hover:bg-gray-50"
      >
        <PiFunnel size={16} />
        Filters
        {activeFilters.length > 0 && (
          <span className="rounded-full bg-[#b20202] px-2 py-0.5 text-xs font-semibold text-white">{activeFilters.length}</span>
        )}
      </button>
      {hasFilters && (
        <button type="button" onClick={onClearAll} className="h-10 px-4 text-sm font-semibold text-[#b20202] hover:underline">
          Clear all
        </button>
      )}
      {activeFilters.map((filter) => (
        <span key={filter.key} className="flex items-center gap-1.5 rounded-full bg-gray-100 pl-3 pr-2 py-1.5 text-sm text-zinc-700">
          {filter.label}
          <button
            type="button"
            aria-label={`Remove ${filter.label} filter`}
            onClick={() => onRemoveFilter(filter.key)}
            className="text-zinc-400 hover:text-zinc-700"
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}
