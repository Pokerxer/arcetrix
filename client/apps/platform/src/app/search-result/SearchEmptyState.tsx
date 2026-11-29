'use client';
import { PiMagnifyingGlass } from 'react-icons/pi';
import { POPULAR_SEARCHES } from '@/context/search-data-support';

interface SearchEmptyStateProps {
  hasQuery: boolean;
  hasFilters: boolean;
  onSearch: (value: string) => void;
  onClearFilters: () => void;
}

export default function SearchEmptyState({ hasQuery, hasFilters, onSearch, onClearFilters }: SearchEmptyStateProps) {
  return (
    <div className="text-center py-20">
      <PiMagnifyingGlass size={64} className="mx-auto text-gray-300 mb-4" />
      <h2 className="text-2xl font-semibold text-gray-900 mb-2">
        {hasQuery ? 'No drinks found' : 'What are you looking for?'}
      </h2>
      <p className="text-gray-500">
        {hasQuery
          ? 'Try a brand, drink type or a shorter search.'
          : 'Enter a drink name, brand or tasting note to start searching.'}
      </p>
      {hasFilters && (
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-4 rounded-xl border border-line px-5 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-gray-50"
        >
          Clear filters
        </button>
      )}
      <div className="mt-8">
        <p className="caption1 text-gray-500 mb-3">Popular searches</p>
        <div className="flex flex-wrap justify-center gap-2">
          {POPULAR_SEARCHES.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onSearch(term)}
              className="rounded-full border border-line px-4 py-2 text-sm text-zinc-700 hover:border-[#b20202] hover:text-[#b20202]"
            >
              {term}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
