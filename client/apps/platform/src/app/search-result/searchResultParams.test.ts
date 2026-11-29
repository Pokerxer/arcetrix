import { describe, it, expect } from 'vitest';
import { canonicalizeSearchParams } from './searchResultParams';

describe('canonicalizeSearchParams', () => {
  it('redirects legacy ?query= to ?search=', () => {
    const result = canonicalizeSearchParams({ query: 'wine' });
    expect(result.redirect).toBe('/search-result?search=wine');
  });

  it('preserves other params and page through the redirect', () => {
    const result = canonicalizeSearchParams({ query: 'wine', sort: 'priceLowToHigh', page: '3' });
    expect(result.redirect).toBe('/search-result?sort=priceLowToHigh&page=3&search=wine');
  });

  it('passes shop params through untouched', () => {
    const result = canonicalizeSearchParams({ search: 'wine', brand: 'jacobs,19-crimes', page: '2' });
    expect(result.redirect).toBeUndefined();
    expect(result.params).toEqual({ search: 'wine', brand: 'jacobs,19-crimes', page: '2' });
  });

  it('canonicalizes away legacy ?query= when both exist (search wins)', () => {
    const result = canonicalizeSearchParams({ query: 'wine', search: 'gin' });
    expect(result.redirect).toBe('/search-result?search=gin');
  });

  it('treats identical query/search as already canonical', () => {
    const result = canonicalizeSearchParams({ query: 'wine', search: 'wine' });
    expect(result.redirect).toBeUndefined();
    expect(result.params).toEqual({ search: 'wine' });
  });

  it('drops an empty query without redirecting', () => {
    const result = canonicalizeSearchParams({ query: '   ', brand: 'jacobs' });
    expect(result.redirect).toBeUndefined();
    expect(result.params).toEqual({ brand: 'jacobs' });
  });
});
