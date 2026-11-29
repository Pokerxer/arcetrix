'use client';
import { useEffect, useState } from 'react';
import { useShoppingLocation } from '@/context/ShoppingLocationContext';
import { shoppingHeaders } from '@/lib/shoppingRequest';
import { API_URL, buildSearchParams } from '@/context/search-data-support';
import type { SearchFilters, SearchResult } from '@/context/search-types';
import { PAGE_SIZE } from './searchResultParams';

export function useSearchResults(query: string, filters: SearchFilters, page: number, retry: number) {
  const { location, revision } = useShoppingLocation();
  const [result, setResult] = useState<SearchResult>({ products: [], total: 0, page, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError(false);
      try {
        if (!query.trim()) {
          setResult({ products: [], total: 0, page, totalPages: 1 });
          return;
        }
        const params = buildSearchParams(query, { ...filters, inStock: filters.inStock ?? false }, page, PAGE_SIZE);
        const res = await fetch(`${API_URL}/api/products/search?${params}`, {
          method: 'GET',
          headers: shoppingHeaders(location),
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`Server error ${res.status}`);
        const data = await res.json();
        if (cancelled || controller.signal.aborted) return;
        if (data.success === false) throw new Error('Search is unavailable');
        const rd = data.data ?? data;
        const pagination = rd.pagination ?? {};
        const total = pagination.totalResults ?? rd.products?.length ?? 0;
        setResult({
          products: rd.products ?? [],
          total,
          page: pagination.currentPage ?? page,
          totalPages: pagination.totalPages ?? Math.max(1, Math.ceil(total / PAGE_SIZE)),
        });
      } catch (err) {
        if (cancelled || controller.signal.aborted || (err as Error).name === 'AbortError') return;
        setError(true);
        setResult({ products: [], total: 0, page, totalPages: 1 });
      } finally {
        if (!cancelled && !controller.signal.aborted) setLoading(false);
      }
    };
    run();
    return () => { cancelled = true; controller.abort(); };
    // filters is an object identity-wise; stringify keeps the effect stable across renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, page, retry, revision, location, JSON.stringify(filters)]);

  return {
    location,
    products: result.products,
    total: result.total,
    totalPages: result.totalPages,
    loading,
    error,
  };
}
