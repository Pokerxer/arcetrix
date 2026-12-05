import type { FilterState } from '../../types/filter.types';

// Inline fold helper (kept local so `node --test` can run this file without an
// extension-less relative import): deduped facet members in the URL fold back
// onto the one canonical value the sidebar renders.
function foldValues(values: string[], fold?: Record<string, string>): string[] {
  if (!fold) return values;
  const out: string[] = [];
  for (const value of values) {
    const canonical = fold[value] ?? value;
    if (!out.includes(canonical)) out.push(canonical);
  }
  return out;
}

export function readShopFilters(
  params: URLSearchParams,
  priceBounds: FilterState['priceRange'],
  opts: { fold?: Record<string, string> } = {},
): Partial<FilterState> {
  const parse = (value: string | null) => value ? (value.includes(',') ? value.split(',') : value) : null;
  const parseFacet = (value: string | null) => {
    const raw = parse(value);
    if (raw == null) return null;
    if (!opts.fold) return raw;
    return Array.isArray(raw) ? foldValues(raw, opts.fold) : (opts.fold[raw] ?? raw);
  };
  return {
    categoryType: parseFacet(params.get('category')),
    subCategoryType: parseFacet(params.get('subcategory')),
    brand: parseFacet(params.get('brand')),
    originCountry: parseFacet(params.get('origin')),
    flavorCategory: parseFacet(params.get('flavor')),
    size: params.get('size') || null,
    volumeRange: params.get('volume') || null,
    priceRange: {
      min: numberParam(params, 'minPrice', priceBounds.min),
      max: numberParam(params, 'maxPrice', priceBounds.max),
    },
    abvRange: params.has('minABV') || params.has('maxABV') ? {
      min: numberParam(params, 'minABV', 0),
      max: numberParam(params, 'maxABV', 100),
    } : null,
    minRating: params.has('minRating') ? numberParam(params, 'minRating', 0) || null : null,
    sortOption: params.get('sort') || '',
    showOnlySale: params.get('sale') === 'true',
    // In stock is the default; ?inStock=false opts into out-of-stock rows.
    inStockOnly: params.get('inStock') !== 'false',
  };
}

function numberParam(params: URLSearchParams, key: string, fallback: number): number {
  const value = params.get(key);
  if (!value?.trim()) return fallback;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

interface CatalogFacets {
  countries?: string[];
  origins?: string[];
  flavors?: Array<{ category?: string }>;
}

export function readCatalogFacets(data: CatalogFacets) {
  return {
    originCountry: data.countries ?? data.origins ?? [],
    flavorCategory: Array.from(new Set((data.flavors ?? []).map(flavor => flavor.category).filter((category): category is string => Boolean(category)))),
  };
}
