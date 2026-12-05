'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import { FilterOptions, FilterState } from '@/types/filter.types';
import SearchableFilterList from './SearchableFilterList';

interface Props {
  filterOptions: FilterOptions;
  pending: FilterState;
  applied: FilterState;
  getCountByOriginCountry: (value: string) => number;
  getCountByFlavorCategory: (value: string) => number;
  onOriginToggle: (value: string) => void;
  onFlavorToggle: (value: string) => void;
  onAbvSelect: (range: { min: number; max: number } | null) => void;
  onRatingSelect: (rating: number) => void;
  onSaleToggle: (checked: boolean) => void;
  /** value → label for origin/flavor facet values. */
  labels: Record<string, string>;
}

const ABV_LABEL = (range: { min: number; max: number }) =>
  range.max === 0 ? 'Non-Alcoholic' : `${range.min}% – ${range.max}% ABV`;

function MiniHeader({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider text-gray-400 first:mt-0">
      {children}
    </p>
  );
}

/**
 * Everything that is not a primary filter (Origin, ABV, Flavour, Rating,
 * On sale) in one collapsed panel — the sidebar shows the drinks journey
 * (availability, category, bottle, price, brand) first.
 */
export default function MoreFiltersSection({
  filterOptions, pending, applied,
  getCountByOriginCountry, getCountByFlavorCategory,
  onOriginToggle, onFlavorToggle, onAbvSelect, onRatingSelect, onSaleToggle,
  labels,
}: Props) {
  const hasOrigin = filterOptions.originCountry.length > 0;
  const hasAbv = (filterOptions.abvRanges?.length ?? 0) > 0;
  const hasFlavor = filterOptions.flavorCategory.length > 0;
  const showSaleToggle = true;

  if (!hasOrigin && !hasAbv && !hasFlavor && !showSaleToggle) return null;

  const formatFacet = (value: string) => labels[value] ?? value.replace(/-/g, ' ');

  return (
    <div className="min-w-0 px-1 pb-2">
      {hasOrigin && (
        <section aria-label="Origin country">
          <MiniHeader>Origin</MiniHeader>
          <SearchableFilterList
            title="Origin countries"
            options={filterOptions.originCountry}
            selected={pending.originCountry}
            applied={applied.originCountry}
            onToggle={onOriginToggle}
            getCount={getCountByOriginCountry}
            formatLabel={formatFacet}
          />
        </section>
      )}

      {hasAbv && (
        <section aria-label="Alcohol strength">
          <MiniHeader>Alcohol (ABV)</MiniHeader>
          <div className="space-y-2">
            {filterOptions.abvRanges.map((range) => {
              const isAppliedSelected = applied.abvRange?.min === range.min && applied.abvRange?.max === range.max;
              const isPendingSelected = pending.abvRange?.min === range.min && pending.abvRange?.max === range.max;
              const isPendingChange = isPendingSelected !== isAppliedSelected;
              return (
                <button
                  key={range.label}
                  type="button"
                  onClick={() => onAbvSelect(isPendingSelected ? null : { min: range.min, max: range.max })}
                  aria-pressed={isPendingSelected}
                  className={`w-full px-3 py-2 rounded-lg border-2 text-left text-sm font-medium transition-all relative ${
                    isPendingSelected
                      ? 'border-[#b20202] bg-[#fdf3f3] text-[#b20202]'
                      : 'border-gray-200 hover:border-gray-400 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {range.label}
                  {isPendingChange && (
                    <span aria-hidden="true" className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-amber-500" />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onAbvSelect(pending.abvRange?.max === 0 ? null : { min: 0, max: 0 })}
              aria-pressed={pending.abvRange?.max === 0}
              className={`w-full px-3 py-2 rounded-lg border-2 text-left text-sm font-medium transition-all relative ${
                pending.abvRange?.max === 0
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                  : 'border-gray-200 hover:border-gray-400 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Non-Alcoholic (0% ABV)
              {pending.abvRange?.max === 0 && (
                <span aria-hidden="true" className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-amber-500" />
              )}
            </button>
          </div>
        </section>
      )}

      {hasFlavor && (
        <section aria-label="Flavour">
          <MiniHeader>Flavour</MiniHeader>
          <SearchableFilterList
            title="Flavours"
            options={filterOptions.flavorCategory}
            selected={pending.flavorCategory}
            applied={applied.flavorCategory}
            onToggle={onFlavorToggle}
            getCount={getCountByFlavorCategory}
            formatLabel={formatFacet}
          />
        </section>
      )}

      <section aria-label="Rating">
        <MiniHeader>Rating</MiniHeader>
        <div className="space-y-1">
          {[5, 4, 3, 2, 1].map((rating) => {
            const isAppliedSelected = applied.minRating === rating;
            const isPendingSelected = pending.minRating === rating;
            const isPendingChange = isPendingSelected !== isAppliedSelected;
            return (
              <button
                key={rating}
                type="button"
                onClick={() => onRatingSelect(rating)}
                aria-pressed={isPendingSelected}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all relative ${
                  isPendingSelected
                    ? 'bg-[#b20202] text-white shadow-sm shadow-[#b20202]/30'
                    : 'hover:bg-gray-50 text-gray-700'
                }`}
              >
                <span className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Icon.PiStarFill
                      key={i}
                      size={14}
                      className={i < rating ? 'text-yellow-400' : 'text-gray-300'}
                    />
                  ))}
                  <span className="text-sm ml-1">& up</span>
                </span>
                {isPendingChange && (
                  <span aria-hidden="true" className="h-3 w-3 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label="On sale">
        <MiniHeader>Offers</MiniHeader>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-gray-50">
          <span className="relative">
            <input
              type="checkbox"
              checked={pending.showOnlySale}
              onChange={(e) => onSaleToggle(e.target.checked)}
              className="sr-only peer"
            />
            <span
              aria-hidden="true"
              className={`block h-6 w-11 rounded-full transition-colors ${pending.showOnlySale ? 'bg-[#b20202]' : 'bg-gray-200'} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#b20202]`}
            >
              <span
                className={`absolute top-[2px] ${pending.showOnlySale ? 'left-[22px]' : 'left-[2px]'} h-5 w-5 rounded-full bg-white shadow-md transition-all`}
              />
            </span>
          </span>
          <span className="flex items-center gap-2 text-sm font-medium text-gray-700">
            <Icon.PiTagSimple size={18} className="text-[#b20202]" aria-hidden="true" />
            On sale only
          </span>
        </label>
      </section>
    </div>
  );
}
