import type { SearchFilters } from '@/context/search-types';

export const PAGE_SIZE = 12;

const SORT_KEYS = ['relevance', 'price_low', 'price_high', 'newest'];
const FACET_KEYS = ['category', 'brand', 'origin'] as const;
const PRICE_KEYS = ['minPrice', 'maxPrice'] as const;

export interface SearchResultState {
  query: string;
  filters: SearchFilters;
  page: number; // 1-based
}

/** Parse /search-result URL params into typed state; invalid values fall back to defaults. */
export function parseSearchResultState(searchParams: URLSearchParams): SearchResultState {
  const query = searchParams.get('query') ?? '';
  const sortParam = searchParams.get('sort');
  const pageParam = parseInt(searchParams.get('page') ?? '1', 10);
  const filters: SearchFilters = { inStock: searchParams.get('inStock') === 'true' };
  if (sortParam && SORT_KEYS.includes(sortParam)) filters.sort = sortParam;
  for (const key of FACET_KEYS) {
    const value = searchParams.get(key);
    if (value) filters[key] = value;
  }
  for (const key of PRICE_KEYS) {
    const value = parseFloat(searchParams.get(key) ?? '');
    if (Number.isFinite(value)) filters[key] = value;
  }
  return { query, filters, page: Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1 };
}

/** Serialize state back to a /search-result URL, omitting defaults. */
export function buildResultUrl(state: SearchResultState): string {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set('query', state.query.trim());
  if (state.filters.sort && state.filters.sort !== 'relevance') params.set('sort', state.filters.sort);
  if (state.filters.inStock) params.set('inStock', 'true');
  for (const key of FACET_KEYS) {
    if (state.filters[key]) params.set(key, String(state.filters[key]));
  }
  for (const key of PRICE_KEYS) {
    if (state.filters[key] !== undefined) params.set(key, String(state.filters[key]));
  }
  if (state.page > 1) params.set('page', String(state.page));
  const qs = params.toString();
  return `/search-result${qs ? `?${qs}` : ''}`;
}

/** Merge a partial update into current state. Page resets to 1 unless keepPage is true.
 *  A new query is a fresh search: it replaces the filters instead of merging. */
export function mergeResultState(
  state: SearchResultState,
  update: { query?: string; filters?: Partial<SearchFilters>; page?: number },
  keepPage = false,
): SearchResultState {
  const freshSearch = update.query !== undefined;
  const filters: SearchFilters = freshSearch
    ? { ...(update.filters ?? {}) }
    : { ...state.filters, ...(update.filters ?? {}) };
  for (const key of Object.keys(filters) as (keyof SearchFilters)[]) {
    if (filters[key] === undefined) delete filters[key];
  }
  return {
    query: update.query ?? state.query,
    filters,
    page: keepPage ? (update.page ?? state.page) : 1,
  };
}

/** Windowed page list for pagination: current ±radius, always including first and last. */
export function pageWindow(current: number, count: number, radius = 2): (number | '…')[] {
  if (count <= 0) return [];
  const pages = new Set<number>([1, count]);
  for (let p = current - radius; p <= current + radius; p++) {
    if (p >= 1 && p <= count) pages.add(p);
  }
  const out: (number | '…')[] = [];
  let prev = 0;
  for (const p of [...pages].sort((a, b) => a - b)) {
    if (prev && p - prev > 1) out.push('…');
    out.push(p);
    prev = p;
  }
  return out;
}
