'use client';
import { useEffect, useState } from 'react';
import { API_URL } from '@/context/search-data-support';

export interface FilterFacets {
  brands: { name: string; slug: string }[];
  origins: string[];
  categories: { name: string; slug: string }[];
  priceRange: { min: number; max: number };
}

/** Catalog-wide facets from the public filter-options endpoint. Fails soft: returns null. */
export function useFilterOptions(retry: number): FilterFacets | null {
  const [facets, setFacets] = useState<FilterFacets | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/products/filter-options`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => { if (data.success && data.data) setFacets(data.data as FilterFacets); })
      .catch(() => { /* facet panel degrades silently */ });
    return () => controller.abort();
  }, [retry]);
  return facets;
}
