'use client';
import { useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import NearbyResultsStatus from '@/components/ShoppingLocation/NearbyResultsStatus';
import type { SearchFilters } from '@/context/search-types';
import SearchHero from './SearchHero';
import SearchFilterBar, { type ActiveFilter } from './SearchFilterBar';
import SearchFilterPanel from './SearchFilterPanel';
import type { FilterFacets } from './useFilterOptions';
import { useFilterOptions } from './useFilterOptions';
import SearchResultsGrid from './SearchResultsGrid';
import SearchEmptyState from './SearchEmptyState';
import SearchPagination from './SearchPagination';
import { PAGE_SIZE, buildResultUrl, mergeResultState, parseSearchResultState } from './searchResultParams';
import { useSearchResults } from './useSearchResults';

const PRICE_LABELS: Record<string, string> = { minPrice: 'Min price', maxPrice: 'Max price' };
const CLEARABLE_FILTERS: Partial<SearchFilters> = {
  category: undefined, brand: undefined, origin: undefined,
  minPrice: undefined, maxPrice: undefined,
};

export default function SearchResultContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const state = useMemo(() => parseSearchResultState(searchParams), [searchParams]);
  const [retry, setRetry] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const { location, products, total, totalPages, loading, error } =
    useSearchResults(state.query, state.filters, state.page, retry);
  const facets = useFilterOptions(retry);

  const update = (
    patch: { query?: string; filters?: Partial<SearchFilters>; page?: number },
    keepPage = false,
  ) => router.push(buildResultUrl(mergeResultState(state, patch, keepPage)));

  const activeFilters: ActiveFilter[] = useMemo(() => {
    const chips: ActiveFilter[] = [];
    const facetLabel = (key: 'category' | 'brand', value: string) => {
      if (!facets) return value;
      const list = key === 'category' ? facets.categories : facets.brands;
      return list.find((item) => item.slug === value)?.name ?? value;
    };
    for (const key of ['category', 'brand', 'origin'] as const) {
      const value = state.filters[key];
      if (value) chips.push({ key, label: key === 'origin' ? value : facetLabel(key, value) });
    }
    for (const key of ['minPrice', 'maxPrice'] as const) {
      const value = state.filters[key];
      if (value !== undefined) chips.push({ key, label: `${PRICE_LABELS[key]}: ₦${value}` });
    }
    return chips;
  }, [state.filters, facets]);

  const hasActiveFilters = activeFilters.length > 0 || state.filters.inStock === true;
  const pageCount = totalPages > 1 ? totalPages : Math.ceil(total / PAGE_SIZE);
  const offset = (state.page - 1) * PAGE_SIZE;

  const heading = error
    ? 'Search drinks'
    : state.query
      ? loading ? 'Searching drinks…' : `${total} drinks found for “${state.query}”`
      : 'Find your next drink';

  const handleSearch = (value: string) => {
    // A new search starts fresh: no filters carry over.
    router.push(buildResultUrl({ query: value, filters: {}, page: 1 }));
  };

  return (
    <>
      <SearchHero heading={heading} query={state.query} onSearch={handleSearch} />
      <section className="shop-product breadcrumb1 lg:pb-20 md:pb-14 pb-10">
        <div className="container">
          <NearbyResultsStatus location={location} loading={loading} sort={state.filters.sort ?? null} />
          {!error && (
            <>
              <SearchFilterBar
                sort={state.filters.sort}
                inStock={state.filters.inStock ?? false}
                activeFilters={activeFilters}
                panelOpen={panelOpen}
                onTogglePanel={() => setPanelOpen((open) => !open)}
                onSortChange={(sort) => update({ filters: { sort } })}
                onInStockChange={(value) => update({ filters: { inStock: value } })}
                onRemoveFilter={(key) => update({ filters: { [key]: undefined } })}
                onClearAll={() => update({ filters: { ...CLEARABLE_FILTERS, inStock: false, sort: undefined } })}
              />
              <SearchFilterPanel
                open={panelOpen}
                facets={facets as FilterFacets | null}
                filters={state.filters}
                onApply={(patch) => update({ filters: patch })}
              />
            </>
          )}
          <div className="list-product-block relative md:pt-10 pt-6">
            {error ? (
              <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-8 text-center">
                <p className="text-sm text-zinc-700">Drinks could not be loaded. Please try again.</p>
                <button
                  type="button"
                  onClick={() => setRetry((value) => value + 1)}
                  className="mt-4 rounded-xl bg-[#b20202] px-5 py-3 text-sm font-semibold text-white"
                >
                  Try again
                </button>
              </div>
            ) : !loading && products.length === 0 ? (
              <SearchEmptyState
                hasQuery={Boolean(state.query)}
                hasFilters={hasActiveFilters}
                onSearch={handleSearch}
                onClearFilters={() => update({ filters: { ...CLEARABLE_FILTERS, inStock: false } })}
              />
            ) : (
              <>
                <SearchResultsGrid products={products} loading={loading} offset={offset} total={total} />
                {!loading && products.length > 0 && (
                  <SearchPagination
                    page={state.page}
                    pageCount={pageCount}
                    onPageChange={(page) => {
                      update({ page }, true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
