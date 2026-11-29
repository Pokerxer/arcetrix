import { describe, it, expect } from 'vitest';
import {
  PAGE_SIZE,
  parseSearchResultState,
  buildResultUrl,
  mergeResultState,
  pageWindow,
} from './searchResultParams';

describe('parseSearchResultState', () => {
  it('parses full state from the URL', () => {
    const state = parseSearchResultState(
      new URLSearchParams('query=wine&sort=price_low&inStock=true&category=wine&brand=jacobs&origin=France&minPrice=5000&maxPrice=20000&page=2'),
    );
    expect(state.query).toBe('wine');
    expect(state.filters).toEqual({
      inStock: true, sort: 'price_low', category: 'wine', brand: 'jacobs',
      origin: 'France', minPrice: 5000, maxPrice: 20000,
    });
    expect(state.page).toBe(2);
  });

  it('applies defaults and rejects invalid values', () => {
    const state = parseSearchResultState(new URLSearchParams('sort=hacker&page=-3'));
    expect(state.query).toBe('');
    expect(state.filters.inStock).toBe(false);
    expect(state.filters.sort).toBeUndefined();
    expect(state.page).toBe(1);
  });
});

describe('buildResultUrl', () => {
  it('omits defaults', () => {
    expect(buildResultUrl({ query: 'wine', filters: {}, page: 1 })).toBe('/search-result?query=wine');
  });

  it('round-trips filters and page', () => {
    const url = buildResultUrl({
      query: 'wine',
      filters: { inStock: true, sort: 'newest', category: 'wine', minPrice: 5000 },
      page: 2,
    });
    expect(url).toBe('/search-result?query=wine&sort=newest&inStock=true&category=wine&minPrice=5000&page=2');
    expect(parseSearchResultState(new URLSearchParams(url.split('?')[1]))).toEqual({
      query: 'wine',
      filters: { inStock: true, sort: 'newest', category: 'wine', minPrice: 5000 },
      page: 2,
    });
  });
});

describe('mergeResultState', () => {
  const base = { query: 'wine', filters: { category: 'wine', sort: 'newest' as const, inStock: true }, page: 3 };

  it('resets page on filter change and removes cleared filters', () => {
    const next = mergeResultState(base, { filters: { category: undefined, inStock: false } });
    expect(next).toEqual({ query: 'wine', filters: { sort: 'newest', inStock: false }, page: 1 });
  });

  it('keeps page when asked', () => {
    expect(mergeResultState(base, { page: 2 }, true).page).toBe(2);
  });

  it('replaces query and filters for a fresh search', () => {
    expect(mergeResultState(base, { query: 'gin', filters: {} })).toEqual({
      query: 'gin', filters: {}, page: 1,
    });
  });
});

describe('pageWindow', () => {
  it('shows all pages without ellipsis when they fit', () => {
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it('adds ellipsis for gaps', () => {
    expect(pageWindow(6, 10)).toEqual([1, '…', 4, 5, 6, 7, 8, '…', 10]);
  });
});
