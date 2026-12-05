'use client';

import { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { FilterState, FilterOptions, SortOption } from '@/types/filter.types';
import { productMatchesCategory, productMatchesSubCategory } from '@/utils/categoryGroups';
import FilterSidebar from './FilterSidebar';
import FilterHeader from './FilterHeader';
import ProductGrid from './ProductGrid';
import PaginationSection from './PaginationSection';
import OnSaleHighlight from './OnSaleHighlight';
import RecentlyViewed from './RecentlyViewed';
import { readShopFilters, readCatalogFacets } from './filterQuery';
import {
  buildFacetTaxonomy,
  foldCounts,
  foldFacetValues,
  type FacetTaxonomy,
} from './filters/filterTaxonomy';
import { ShopTasteChips, ShopPlannerBanner, ShopBottleRequest, ShopRecentBar } from './ShopEngagement';
import { splitForPlanner } from './shop-engagement';

// filter-state key → URL param name for everything the server understands
const FILTER_URL_KEYS: Partial<Record<keyof FilterState, string>> = {
  categoryType: 'category',
  subCategoryType: 'subcategory',
  brand: 'brand',
  originCountry: 'origin',
  flavorCategory: 'flavor',
  sortOption: 'sort',
  minRating: 'minRating',
};

// Facet keys whose values may be deduped aliases of one another (audit item 8):
// state holds the canonical value, the URL carries every member slug.
const FACET_KEYS = new Set<keyof FilterState>([
  'categoryType', 'subCategoryType', 'brand', 'originCountry', 'flavorCategory',
]);

function foldOne(value: string | string[] | null, fold: Record<string, string>): string | string[] | null {
  if (value == null) return null;
  if (Array.isArray(value)) return foldFacetValues(value, fold);
  return fold[value] ?? value;
}

// Canonical (display) values → the member slugs the server matches exactly.
function expandOne(value: string | string[] | null, aliases: Record<string, string[]>): string[] | null {
  if (value == null) return null;
  const list = Array.isArray(value) ? value : [value];
  const out = new Set<string>();
  for (const item of list) {
    for (const member of aliases[item] ?? [item]) out.add(member);
  }
  return out.size ? [...out] : null;
}

function foldFilterState(state: FilterState, fold: Record<string, string> | undefined): FilterState {
  if (!fold) return state;
  return {
    ...state,
    brand: foldOne(state.brand, fold) as FilterState['brand'],
    originCountry: foldOne(state.originCountry, fold) as FilterState['originCountry'],
    categoryType: foldOne(state.categoryType, fold) as FilterState['categoryType'],
    subCategoryType: foldOne(state.subCategoryType, fold) as FilterState['subCategoryType'],
    flavorCategory: foldOne(state.flavorCategory, fold) as FilterState['flavorCategory'],
  };
}

const SORT_OPTIONS: SortOption[] = [
  { value: '', label: 'Recommended' },
  { value: 'nearest', label: 'Nearest sellers' },
  { value: 'newest', label: 'Newest Arrivals' },
  { value: 'priceLowToHigh', label: 'Price: Low to High' },
  { value: 'priceHighToLow', label: 'Price: High to Low' },
  { value: 'discountHighToLow', label: 'Biggest Discount' },
  { value: 'popularity', label: 'Most Popular' },
  { value: 'bestselling', label: 'Best Selling' },
  { value: 'rating', label: 'Highest Rated' },
];

function isDiscountActive(discount: any): boolean {
  if (!discount || !discount.value) return false;
  const now = new Date();
  if (discount.startDate && now < new Date(discount.startDate)) return false;
  if (discount.endDate && now > new Date(discount.endDate)) return false;
  return true;
}

function createDefaultFilters(priceRange: FilterOptions['priceRange']): FilterState {
  return {
    size: null,
    color: null,
    brand: null,
    priceRange,
    showOnlySale: false,
    sortOption: '',
    originCountry: null,
    categoryType: null,
    subCategoryType: null,
    flavorCategory: null,
    minRating: null,
    abvRange: null,
    volumeRange: null,
    inStockOnly: true,
  };
}

function validateFilters(filters: FilterState): FilterState {
  const validated = { ...filters };

  if (validated.categoryType !== null && validated.categoryType !== undefined && !Array.isArray(validated.categoryType)) {
    validated.categoryType = [validated.categoryType];
  }

  if (validated.subCategoryType !== null && validated.subCategoryType !== undefined && !Array.isArray(validated.subCategoryType)) {
    validated.subCategoryType = [validated.subCategoryType];
  }

  if (validated.brand !== null && validated.brand !== undefined && !Array.isArray(validated.brand)) {
    validated.brand = [validated.brand];
  }

  if (validated.originCountry !== null && validated.originCountry !== undefined && !Array.isArray(validated.originCountry)) {
    validated.originCountry = [validated.originCountry];
  }

  if (validated.flavorCategory !== null && validated.flavorCategory !== undefined && !Array.isArray(validated.flavorCategory)) {
    validated.flavorCategory = [validated.flavorCategory];
  }

  if (validated.minRating && (typeof validated.minRating !== 'number' || validated.minRating < 1 || validated.minRating > 5)) {
    validated.minRating = null;
  }

  if (validated.priceRange) {
    if (typeof validated.priceRange.min !== 'number' || validated.priceRange.min < 0) {
      validated.priceRange.min = 0;
    }
    if (typeof validated.priceRange.max !== 'number' || validated.priceRange.max < validated.priceRange.min) {
      validated.priceRange.max = 100000;
    }
  }

  if (validated.abvRange) {
    if (typeof validated.abvRange.min !== 'number' || validated.abvRange.min < 0) {
      validated.abvRange.min = 0;
    }
    if (typeof validated.abvRange.max !== 'number' || validated.abvRange.max < validated.abvRange.min) {
      validated.abvRange.max = 100;
    }
  }

  return validated;
}

function buildFilterUrlParams(filters: FilterState, filterOptions: FilterOptions): string {
  const params = new URLSearchParams();
  const aliases = filterOptions.facetTaxonomy?.aliases ?? {};

  const addFacetParam = (paramName: string, value: string | string[] | null) => {
    const expanded = expandOne(value, aliases);
    if (expanded && expanded.length > 0) {
      params.set(paramName, expanded.join(','));
    }
  };

  addFacetParam('category', filters.categoryType);
  addFacetParam('subcategory', filters.subCategoryType);
  addFacetParam('brand', filters.brand);
  addFacetParam('origin', filters.originCountry);
  addFacetParam('flavor', filters.flavorCategory);

  if (filters.sortOption) {
    params.set('sort', filters.sortOption);
  }

  if (filters.showOnlySale) {
    params.set('sale', 'true');
  }

  if (filters.minRating) {
    params.set('minRating', filters.minRating.toString());
  }

  // In-stock-only is the default; only the "include out of stock" state is a URL pin.
  if (filters.inStockOnly === false) {
    params.set('inStock', 'false');
  }

  if (filters.priceRange) {
    if (filters.priceRange.min !== (filterOptions.priceRange?.min ?? 0)) {
      params.set('minPrice', filters.priceRange.min.toString());
    }
    if (filters.priceRange.max !== (filterOptions.priceRange?.max ?? 100000)) {
      params.set('maxPrice', filters.priceRange.max.toString());
    }
  }

  if (filters.abvRange) {
    if (filters.abvRange.min !== 0 || filters.abvRange.max !== 100) {
      params.set('minABV', filters.abvRange.min.toString());
      params.set('maxABV', filters.abvRange.max.toString());
    }
  }

  if (filters.volumeRange) {
    params.set('volume', filters.volumeRange);
  }

  if (filters.size) {
    params.set('size', filters.size);
  }

  return params.toString();
}

const EMPTY_CATEGORY_SVG = (
  <svg className="w-10 h-10 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
  </svg>
);

const CLEAR_ALL_SVG = (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

interface ServerFacetCounts {
  brands: Record<string, number>;
  origins: Record<string, number>;
  categories: Record<string, number>;
  subcategories: Record<string, number>;
  flavors: Record<string, number>;
}

interface Props {
  productPerPage: number;
  slug?: string;
  productStyle: string;
  data?: any[];
  initialFilters?: Partial<FilterState>;
  onFilterChange?: (key: keyof FilterState, value: any) => void;
  isLoading?: boolean;
  showOutOfStock?: boolean;
  onToggleSourcing?: (enabled: boolean) => void;
  searchQuery?: string | null;
  layoutCol: number;
  onLayoutChange: (col: number) => void;
  // ── Server-paginated mode ────────────────────────────────────────────────
  // When set, `data` is ONE page that the API has already filtered and sorted:
  // the grid renders it as-is and pages by URL. Left off, the component keeps
  // its original behaviour of filtering/sorting/slicing a locally held list —
  // which the deals view still relies on.
  serverPaged?: boolean;
  hasShoppingLocation?: boolean;
  personalizedOrder?: boolean;
  serverPage?: number;
  serverPageCount?: number;
  serverTotal?: number;
  serverFacetCounts?: ServerFacetCounts;
  onServerPageChange?: (zeroBasedPage: number) => void;
  /**
   * Builds the crawlable `href` for a page control (`page` is 1-based). Only
   * meaningful alongside `serverPaged`, where `?page=` is a real URL; the
   * local-slicing mode pages purely in component state and has nothing to link to.
   */
  serverPageHref?: (page: number) => string;
  /**
   * Marketplace (not a tenant subdomain): adds the Stage 3 engagement pieces —
   * taste chips, occasion-planner banner, bottle request box, recently viewed
   * bar. Tenant shops keep today's page.
   */
  marketplace?: boolean;
}

const Shop: React.FC<Props> = ({
  data,
  productPerPage,
  productStyle,
  initialFilters,
  onFilterChange,
  isLoading = false,
  showOutOfStock = false,
  onToggleSourcing,
  searchQuery = null,
  layoutCol: externalLayoutCol,
  onLayoutChange: externalOnLayoutChange,
  serverPaged = false,
  hasShoppingLocation = false,
  personalizedOrder = false,
  serverPage = 0,
  serverPageCount = 1,
  serverTotal,
  serverFacetCounts,
  onServerPageChange,
  serverPageHref,
  marketplace = false,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sortOptions = SORT_OPTIONS
    .filter(option => option.value !== 'nearest' || hasShoppingLocation)
    .map(option => option.value === '' && personalizedOrder ? { ...option, label: 'For you' } : option);

  // State
  const [internalLayoutCol, setInternalLayoutCol] = useState<number>(4);
  const [openSidebar, setOpenSidebar] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);

  const layoutCol = externalLayoutCol ?? internalLayoutCol;
  const handleLayoutChange = (col: number) => {
    if (externalOnLayoutChange) {
      externalOnLayoutChange(col);
    } else {
      setInternalLayoutCol(col);
    }
  };

  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    size: [],
    color: [],
    brand: [],
    originCountry: [],
    categoryType: [],
    subCategoryType: [],
    flavorCategory: [],
    priceRange: { min: 0, max: 100000 },
    abvRanges: [
      { min: 0, max: 5, label: 'Low (0-5%)' },
      { min: 5, max: 10, label: 'Light (5-10%)' },
      { min: 10, max: 20, label: 'Medium (10-20%)' },
      { min: 20, max: 40, label: 'Strong (20-40%)' },
      { min: 40, max: 100, label: 'Very Strong (40%+)' },
    ],
    volumes: [],
  });

  // Initialize filters - use initialFilters from URL if available
  const [filters, setFilters] = useState<FilterState>(() => {
    if (initialFilters) {
      const merged = { ...createDefaultFilters(filterOptions.priceRange), ...initialFilters };
      if (!merged.priceRange || typeof merged.priceRange.min !== 'number') {
        merged.priceRange = filterOptions.priceRange;
      }
      return merged;
    }
    return createDefaultFilters(filterOptions.priceRange);
  });

  // Reset to page 0 when filters change
  useEffect(() => {
    setCurrentPage(0);
  }, [filters]);

  // Sync filters with initialFilters when URL params change (e.g., from direct links)
  const initialFiltersRef = useRef(initialFilters);
  useEffect(() => {
    if (initialFilters && initialFilters !== initialFiltersRef.current) {
      initialFiltersRef.current = initialFilters;
      setFilters(prev => {
        // Deduped facets: URL members fold back to the canonical value the
        // sidebar renders (see filterTaxonomy.ts).
        const folded = foldFilterState(initialFilters as FilterState, filterOptions.facetTaxonomy?.fold);
        const merged = { ...prev, ...folded };
        if (!merged.priceRange || typeof merged.priceRange.min !== 'number') {
          merged.priceRange = filterOptions.priceRange;
        }
        return merged;
      });
    }
  }, [initialFilters, filterOptions.priceRange, filterOptions.facetTaxonomy]);

  // Sync URL-driven filter state on navigation. Without this, a stale
  // selection (e.g. brand "The Macallan") survives a navigation to
  // ?brand=Ardbeg and client-side filtering zeroes out the results.
  useEffect(() => {
    const fromUrl = readShopFilters(
      new URLSearchParams(searchParams.toString()),
      filterOptions.priceRange,
      { fold: filterOptions.facetTaxonomy?.fold },
    );

    setFilters(prev => {
      const changed = (Object.keys(fromUrl) as (keyof FilterState)[]).some(
        (k) => JSON.stringify(prev[k] ?? null) !== JSON.stringify(fromUrl[k] ?? null)
      );
      if (!changed) return prev;
      urlStateRef.current = { ...urlStateRef.current, ...fromUrl };
      return { ...prev, ...fromUrl };
    });
  }, [searchParams, filterOptions.priceRange, filterOptions.facetTaxonomy]);

  const offset = currentPage * productPerPage;

  const filterOptionsInitialized = useRef(false);

  const [allProducts, setAllProducts] = useState<any[]>([]);

  useEffect(() => {
    if (!data || data.length === 0 || filterOptionsInitialized.current) return;
    setAllProducts(data);
  }, [data]);

  useEffect(() => {
    if ((!data && !allProducts) || (data && data.length === 0 && allProducts.length === 0) || filterOptionsInitialized.current) return;

    const productsToUse = allProducts.length > 0 ? allProducts : (data || []);

    const brands = Array.from(new Set(productsToUse.map(p => p.brand?.name).filter(Boolean))) as string[];
    const origins = Array.from(new Set(productsToUse.map(p => p.originCountry).filter(Boolean))) as string[];
    const categoryTypes = Array.from(new Set(productsToUse.map(p => p.category?.slug).filter(Boolean))) as string[];
    const subCategoryTypes = Array.from(new Set(productsToUse.map(p => p.subCategory?.slug).filter(Boolean))) as string[];
    const flavorCategories = Array.from(
      new Set(productsToUse.flatMap(p => p.flavors?.map((f: any) => f.category) || []).filter(Boolean))
    ) as string[];
    const sizes = Array.from(new Set(
      productsToUse.flatMap(p => p.sizes?.map((s: any) => s.displayName || s.size).filter(Boolean) || [])
    )) as string[];

    const allPrices = productsToUse.flatMap(p => [
      p.priceRange?.min || 0,
      p.priceRange?.max || 0,
      ...(p.sizes?.map((s: any) => s.priceRange?.min || 0) || [])
    ]).filter(price => price > 0);

    const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;
    const maxPrice = allPrices.length > 0 ? Math.max(...allPrices) : 100000;

    setFilterOptions(prev => ({
      size: sizes,
      color: [] as string[],
      brand: brands,
      originCountry: origins,
      categoryType: categoryTypes,
      subCategoryType: subCategoryTypes,
      flavorCategory: flavorCategories,
      priceRange: { min: minPrice, max: maxPrice },
      abvRanges: prev.abvRanges,
      volumes: prev.volumes,
    }));

    setFilters(prev => ({
      ...prev,
      priceRange: readShopFilters(new URLSearchParams(searchParams.toString()), { min: minPrice, max: maxPrice }).priceRange!
    }));

    filterOptionsInitialized.current = true;
  }, [data, allProducts, searchParams]);

  // Catalog-wide facets — the page-derived options above only see the loaded
  // (already filtered, first-page) products, so brands/origins/categories not
  // on that page would be invisible. Fetch the full catalog facets once and
  // override those option lists.
  useEffect(() => {
    let alive = true;
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
    interface RawBrand { name: string; slug?: string }
    interface RawCategory { name?: string; slug: string; type?: string | null }
    interface RawSubCategory { name?: string; slug: string; parent?: { slug?: string | null; name?: string | null } | null }
    interface RawFacets {
      brands?: RawBrand[];
      origins?: string[];
      countries?: string[];
      categories?: RawCategory[];
      subCategories?: RawSubCategory[];
      flavors?: Array<{ category?: string }>;
      priceRange?: { min?: number; max?: number };
    }
    fetch(`${base}/api/products/filter-options`)
      .then((r) => r.json())
      .then((json: { success?: boolean; data?: RawFacets }) => {
        if (!alive || !json?.success) return;
        const d = json.data || {};
        const catalogFacets = readCatalogFacets(d);
        // The taxonomy layer normalizes once: human labels, duplicate collapse,
        // beverage-only parent groups, A–Z brands (see filterTaxonomy.ts).
        const taxonomy: FacetTaxonomy = buildFacetTaxonomy(
          (d.categories ?? []).filter((c): c is RawCategory => Boolean(c?.slug)),
          (d.subCategories ?? []).filter((s): s is RawSubCategory => Boolean(s?.slug)),
          (d.brands ?? []).filter((b): b is RawBrand => Boolean(b?.name)),
        );
        setFilterOptions((prev) => ({
          ...prev,
          ...(d.brands?.length
            ? { brand: taxonomy.brandGroups.flatMap((g) => g.options.map((o) => o.value)) }
            : {}),
          ...(catalogFacets.originCountry.length ? { originCountry: catalogFacets.originCountry } : {}),
          ...(catalogFacets.flavorCategory.length ? { flavorCategory: catalogFacets.flavorCategory } : {}),
          ...(d.categories?.length
            ? { categoryType: taxonomy.groups.flatMap((g) => g.categories.map((c) => c.value)) }
            : {}),
          ...(d.subCategories?.length
            ? { subCategoryType: taxonomy.groups.flatMap((g) => g.subFamilies.flatMap((f) => f.options.map((o) => o.value))) }
            : {}),
          ...(d.priceRange?.max != null && d.priceRange.max > 0
            ? { priceRange: { min: d.priceRange.min ?? 0, max: d.priceRange.max } }
            : {}),
          facetTaxonomy: taxonomy,
        }));
        // Widen the active price filter to the catalog bounds so client-side
        // filtering never hides products the server returned. Skip when the
        // URL already pins an explicit price range.
        const hasUrlPrice = searchParams.get('minPrice') || searchParams.get('maxPrice');
        const catalogMin = d.priceRange?.min ?? 0;
        const catalogMax = d.priceRange?.max ?? 0;
        if (catalogMax > 0 && !hasUrlPrice) {
          setFilters((prev) => ({
            ...prev,
            priceRange: {
              min: Math.min(prev.priceRange?.min ?? catalogMin, catalogMin),
              max: Math.max(prev.priceRange?.max ?? catalogMax, catalogMax),
            },
          }));
        }
      })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The price range is only a *filter* once it differs from the bounds the
  // sidebar is offering — same rule buildFilterUrlParams uses to decide whether
  // minPrice/maxPrice belong in the URL. Without this, the placeholder default
  // (0–100,000, used before the catalog's real bounds arrive) silently dropped
  // every product over ₦100,000 from the first render — so they never appeared
  // in the server-rendered HTML a crawler sees.
  const priceFilterActive = useMemo(() => {
    const active = filters.priceRange;
    const bounds = filterOptions.priceRange;
    if (!active) return false;
    if (!bounds) return true;
    return active.min !== bounds.min || active.max !== bounds.max;
  }, [filters.priceRange, filterOptions.priceRange]);

  // Filter products
  const filteredProducts = useMemo(() => {
    if (!data || data.length === 0) return [];

    // Server-paginated: `data` is one page the API already filtered. Re-running
    // the predicates here would drop rows from a page that is only 24 long and
    // has no visibility of the other pages — every sidebar filter is sent to
    // the API instead (see updateFilter/handleApplyFilters).
    if (serverPaged) return data;

    const isArrayFilter = (value: any): value is string[] => Array.isArray(value);

    return data.filter(product => {
      if (filters.size) {
        const hasSize = product.sizes?.some((s: any) =>
          (s.displayName === filters.size) || (s.size === filters.size)
        );
        if (!hasSize) return false;
      }

      if (filters.brand) {
        if (isArrayFilter(filters.brand)) {
          if (!filters.brand.includes(product.brand?.name)) return false;
        } else if (product.brand?.name !== filters.brand) return false;
      }

      if (filters.originCountry) {
        if (isArrayFilter(filters.originCountry)) {
          if (!filters.originCountry.includes(product.originCountry)) return false;
        } else if (product.originCountry !== filters.originCountry) return false;
      }

      if (filters.categoryType) {
        // Umbrella slugs (wines, spirits, …) match on category.type so the
        // client agrees with the server-side expansion in searchFilter.helper.js.
        if (!productMatchesCategory(product.category, filters.categoryType)) return false;
      }

      if (filters.subCategoryType) {
        // Exact/suffix/prefix-family matching — same rule the server filter
        // applies (searchFilter.helper.js), so grid and API agree.
        if (!productMatchesSubCategory(product.subCategory, filters.subCategoryType)) return false;
      }

      if (filters.flavorCategory) {
        const productFlavors = product.flavors?.map((f: any) => f.category) || [];
        if (isArrayFilter(filters.flavorCategory)) {
          if (!filters.flavorCategory.some((fc: string) => productFlavors.includes(fc))) return false;
        } else if (!productFlavors.includes(filters.flavorCategory)) return false;
      }

      if (priceFilterActive) {
        const productMinPrice = product.priceRange?.min || 0;
        const productMaxPrice = product.priceRange?.max || productMinPrice;
        const filterMinPrice = filters.priceRange?.min ?? 0;
        const filterMaxPrice = filters.priceRange?.max ?? Infinity;
        if (productMaxPrice < filterMinPrice || productMinPrice > filterMaxPrice) return false;
      }

      if (filters.minRating && (product.averageRating || 0) < filters.minRating) return false;

      if (filters.showOnlySale) {
        const hasActiveSale = product.availableAt?.some((sp: any) => {
          if (!sp.isOnSale) return false;
          const hasDiscountValue = sp.saleDiscountValue > 0;
          const hasActiveDiscount = sp.discount?.value > 0 && isDiscountActive(sp.discount);

          if (!hasDiscountValue && !hasActiveDiscount) return false;

          const now = new Date();
          if (hasDiscountValue) {
            const start = sp.saleStartDate ? new Date(sp.saleStartDate) : null;
            const end = sp.saleEndDate ? new Date(sp.saleEndDate) : null;
            if (start && now < start) return false;
            if (end && now > end) return false;
          }
          return sp.sizes?.some((s: any) => {
            const original = s.pricing?.originalWebsitePrice ?? 0;
            const current = s.pricing?.websitePrice ?? 0;
            return original > current;
          });
        });
        if (!hasActiveSale) return false;
      }

      if (filters.abvRange) {
        const productAbv = product.abv || 0;
        if (filters.abvRange.max === 0) {
          if (productAbv > 0) return false;
        } else {
          if (productAbv < filters.abvRange.min || productAbv > filters.abvRange.max) return false;
        }
      }

      if (filters.volumeRange) {
        const hasVolume = product.sizes?.some((s: any) => {
          const sizeStr = String(s.size || s.displayName || '').toLowerCase();
          const volumeStr = filters.volumeRange!.toLowerCase();
          return sizeStr.includes(volumeStr) || volumeStr.includes(sizeStr);
        });
        if (!hasVolume) return false;
      }

      return true;
    });
  }, [data, filters, priceFilterActive, serverPaged]);

  // Sort products
  const sortedProducts = useMemo(() => {
    if (filteredProducts.length === 0) return [];

    // Server-paginated: sorting is done by the API over the whole result set.
    // Re-sorting 24 rows here would order each page correctly and the series
    // wrongly — page 2 of "price low to high" would start over at the cheapest.
    if (serverPaged) return filteredProducts;

    const sorted = [...filteredProducts];

    switch (filters.sortOption) {
      case 'priceLowToHigh':
        return sorted.sort((a, b) => (a.priceRange?.min || 0) - (b.priceRange?.min || 0));
      case 'priceHighToLow':
        return sorted.sort((a, b) => (b.priceRange?.min || 0) - (a.priceRange?.min || 0));
      case 'discountHighToLow':
        return sorted.sort((a, b) => {
          const getSavings = (product: any) => {
            const savings = (product.availableAt || []).flatMap((sp: any) =>
              (sp.sizes || []).map((s: any) => {
                const orig = s.pricing?.originalWebsitePrice || 0;
                const current = s.pricing?.websitePrice || orig;
                return orig > current ? orig - current : 0;
              })
            );
            return savings.length > 0 ? Math.max(...savings) : 0;
          };
          return getSavings(b) - getSavings(a);
        });
      case 'popularity':
      case 'bestselling':
        return sorted.sort((a, b) => (b.totalSold || 0) - (a.totalSold || 0));
      case 'rating':
        return sorted.sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0));
      case 'newest':
        return sorted.sort((a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
      default:
        return sorted;
    }
  }, [filteredProducts, filters.sortOption, serverPaged]);

  const pageCount = serverPaged
    ? Math.max(1, serverPageCount)
    : Math.max(1, Math.ceil(sortedProducts.length / productPerPage));
  const currentProducts = serverPaged
    ? sortedProducts
    : sortedProducts.slice(offset, offset + productPerPage);
  const activePage = serverPaged ? serverPage : currentPage;
  // Header count: the number of matches across the series, not this page.
  const headerTotal = serverPaged ? (serverTotal ?? sortedProducts.length) : sortedProducts.length;

  // Scroll to top when page changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activePage]);

  // Per-facet tallies for the sidebar.
  //
  // These used to be derived from the loaded product array, which worked only
  // because the shop held the whole catalogue. Server-side paging leaves 24
  // products in memory, and counting those would quietly render "Ardbeg (1)"
  // next to a brand with 40 products — or a zero, which reads as "no results
  // here" and stops people clicking. So in server-paged mode they come from the
  // API's `filters.counts`, computed over the entire match (see
  // getSearchFilters). The local derivation stays for the deals view, which
  // genuinely does hold everything it is counting.
  //
  // Both branches fold counts through the facet taxonomy so collapsed
  // duplicates ("…scotch" / "…scotch-1") sum into the one canonical value the
  // sidebar renders.
  const facetFold = filterOptions.facetTaxonomy?.fold;
  const filterCounts = useMemo(() => {
    if (serverPaged) {
      const c = serverFacetCounts;
      const toMap = (o?: Record<string, number>) =>
        new Map(Object.entries(foldCounts(o ?? {}, facetFold ?? {})));
      return {
        brands: toMap(c?.brands),
        origins: toMap(c?.origins),
        categories: toMap(c?.categories),
        subcategories: toMap(c?.subcategories),
        flavors: toMap(c?.flavors),
      };
    }

    const brands = new Map<string, number>();
    const origins = new Map<string, number>();
    const categories = new Map<string, number>();
    const subcategories = new Map<string, number>();
    const flavors = new Map<string, number>();
    const canonical = (value: string) => (facetFold?.[value] ?? value);

    if (data) {
      for (const item of data) {
        const brandName = item.brand?.name;
        if (brandName) {
          const key = canonical(brandName);
          brands.set(key, (brands.get(key) || 0) + 1);
        }

        const origin = item.originCountry;
        if (origin) origins.set(origin, (origins.get(origin) || 0) + 1);

        const catSlug = item.category?.slug;
        if (catSlug) {
          const key = canonical(catSlug);
          categories.set(key, (categories.get(key) || 0) + 1);
        }

        const subSlug = item.subCategory?.slug;
        if (subSlug) {
          const key = canonical(subSlug);
          subcategories.set(key, (subcategories.get(key) || 0) + 1);
        }

        const productFlavors = item.flavors || [];
        for (const f of productFlavors) {
          const fc = f.category;
          if (fc) flavors.set(fc, (flavors.get(fc) || 0) + 1);
        }
      }
    }

    return { brands, origins, categories, subcategories, flavors };
  }, [data, serverPaged, serverFacetCounts, facetFold]);

  const getCountByBrand = useCallback(
    (brand: string) => filterCounts.brands.get(brand) || 0,
    [filterCounts]
  );
  const getCountByOriginCountry = useCallback(
    (country: string) => filterCounts.origins.get(country) || 0,
    [filterCounts]
  );
  const getCountByCategoryType = useCallback(
    (cat: string) => filterCounts.categories.get(cat) || 0,
    [filterCounts]
  );
  const getCountBySubCategoryType = useCallback(
    (sub: string) => filterCounts.subcategories.get(sub) || 0,
    [filterCounts]
  );
  const getCountByFlavorCategory = useCallback(
    (flavor: string) => filterCounts.flavors.get(flavor) || 0,
    [filterCounts]
  );

  const hasFilteredResults = sortedProducts.length > 0;

  // ref that tracks filter state for the URL-building closure so updateFilter
  // doesn't need [filters] as a dependency (stabilizes the callback ref)
  const urlStateRef = useRef(filters);
  // Dedupe aliases for the URL-writing closure, same stabilization pattern.
  const urlStateFacets = useRef<FacetTaxonomy | null>(null);
  useEffect(() => {
    urlStateFacets.current = filterOptions.facetTaxonomy ?? null;
  }, [filterOptions.facetTaxonomy]);


  const updateFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    urlStateRef.current = { ...urlStateRef.current, [key]: value };

    setFilters(prev => ({ ...prev, [key]: value }));

    // Start from the current URL so unrelated params (search, minPrice,
    // origin, ABV, …) survive a single-filter change — rebuilding from
    // scratch silently dropped every param this function didn't know about.
    const params = new URLSearchParams(searchParams.toString());
    // Any filter change restarts the series — page 4 of the old result set is
    // meaningless against the new one, and often past its end.
    params.delete('page');

    const aliases = urlStateFacets.current?.aliases;
    const urlKey = FILTER_URL_KEYS[key];
    if (urlKey && FACET_KEYS.has(key)) {
      // Deduped facet value → every member slug, so the server's exact
      // category/brand matching still sees each collapsed variant.
      const expanded = expandOne(value as string | string[] | null, aliases ?? {});
      const joined = expanded ? expanded.filter(Boolean).join(',') : '';
      if (joined) params.set(urlKey, joined);
      else params.delete(urlKey);
    } else if (urlKey) {
      const joined = Array.isArray(value)
        ? (value as string[]).filter(Boolean).join(',')
        : value
          ? String(value)
          : '';
      if (joined) params.set(urlKey, joined);
      else params.delete(urlKey);
    } else if (key === 'showOnlySale') {
      if (value) params.set('sale', 'true');
      else {
        params.delete('sale');
        params.delete('saleType');
      }
    } else if (key === 'priceRange') {
      // Chip removal resets the range to the defaults — clear any URL pin.
      params.delete('minPrice');
      params.delete('maxPrice');
    } else if (key === 'size' || key === 'volumeRange') {
      // Once paging is server-side these can no longer be applied locally: the
      // API owns which products are on this page. Same param names
      // buildFilterUrlParams already used.
      const param = key === 'size' ? 'size' : 'volume';
      if (value) params.set(param, String(value));
      else params.delete(param);
    } else if (key === 'abvRange') {
      const range = value as { min: number; max: number } | null;
      if (range && (range.min !== 0 || range.max !== 100)) {
        params.set('minABV', String(range.min));
        params.set('maxABV', String(range.max));
      } else {
        params.delete('minABV');
        params.delete('maxABV');
      }
    } else if (key === 'inStockOnly') {
      // In stock only is the default — only "include out of stock" is a pin.
      if (value === false) params.set('inStock', 'false');
      else params.delete('inStock');
    }
    // `color` has no catalog data behind it and no server-side equivalent.

    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [pathname, router, searchParams]);

  const handleClearAll = useCallback(() => {
    setFilters(createDefaultFilters(filterOptions.priceRange));
    router.replace(pathname, { scroll: false });
  }, [filterOptions.priceRange, pathname, router]);

  // Remove only the search param — used by the "Search" chip in ActiveFilters.
  const handleClearSearch = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('search');
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [pathname, router, searchParams]);

  const handlePageChange = useCallback((selected: number) => {
    if (serverPaged && onServerPageChange) onServerPageChange(selected);
    else setCurrentPage(selected);
  }, [serverPaged, onServerPageChange]);

  const handleApplyFilters = useCallback((pendingFilters: FilterState) => {
    const validatedFilters = validateFilters(pendingFilters);

    setFilters(validatedFilters);

    const params = new URLSearchParams(buildFilterUrlParams(validatedFilters, filterOptions));
    // Filters replace the whole query string — keep an active search alive.
    const search = searchParams.get('search');
    if (search) params.set('search', search);
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [filterOptions, pathname, router, searchParams]);

  const engage = marketplace && !filters.showOnlySale;
  const [beforePlanner, afterPlanner] = engage ? splitForPlanner(currentProducts) : [currentProducts, []];

  return (
    <>
      {!filters.showOnlySale && (
        <OnSaleHighlight products={data || []} />
      )}

      <FilterSidebar
        open={openSidebar}
        onClose={() => setOpenSidebar(false)}
        filters={filters}
        updateFilter={updateFilter}
        data={data || []}
        filterOptions={filterOptions}
        getCountByBrand={getCountByBrand}
        getCountByOriginCountry={getCountByOriginCountry}
        getCountByCategoryType={getCountByCategoryType}
        getCountBySubCategoryType={getCountBySubCategoryType}
        getCountByFlavorCategory={getCountByFlavorCategory}
        onApplyFilters={handleApplyFilters}
      />
      <div className={`shop-product breadcrumb1 ${onToggleSourcing ? 'pb-10 pt-4 sm:pt-6 md:pb-14 lg:pb-20 lg:pt-8' : 'py-10 md:py-14 lg:py-20'}`}>
        <h2 className="sr-only">Product listings</h2>
        <div className="container">
          {isLoading ? (
            <div className="list-product-block relative animate-fade-in">
              <FilterHeader
                onOpenSidebar={() => setOpenSidebar(true)}
                layoutCol={layoutCol}
                onLayoutChange={handleLayoutChange}
                filters={filters}
                updateFilter={updateFilter}
                sortOptions={sortOptions}
                totalProducts={serverTotal ?? 0}
                isLoading
                onClearAllFilters={handleClearAll}
                defaultPriceRange={filterOptions.priceRange}
                facetLabels={filterOptions.facetTaxonomy?.labels}
                searchQuery={searchQuery}
                onClearSearch={handleClearSearch}
                sourcingEnabled={showOutOfStock}
                onToggleSourcing={onToggleSourcing}
              />
              {engage && <ShopTasteChips />}
              <ProductGrid
                products={[]}
                layoutCol={layoutCol}
                productStyle={productStyle}
                isLoading={true}
              />
            </div>
          ) : (
            <div className="list-product-block relative">
              <FilterHeader
                onOpenSidebar={() => setOpenSidebar(true)}
                layoutCol={layoutCol}
                onLayoutChange={handleLayoutChange}
                filters={filters}
                updateFilter={updateFilter}
                sortOptions={sortOptions}
                totalProducts={headerTotal}
                onClearAllFilters={handleClearAll}
                defaultPriceRange={filterOptions.priceRange}
                facetLabels={filterOptions.facetTaxonomy?.labels}
                searchQuery={searchQuery}
                onClearSearch={handleClearSearch}
                sourcingEnabled={showOutOfStock}
                onToggleSourcing={onToggleSourcing}
              />
              {engage && <ShopTasteChips />}
              {hasFilteredResults ? (
                <>
                  <ProductGrid
                    products={beforePlanner}
                    layoutCol={layoutCol}
                    productStyle={productStyle}
                    isLoading={false}
                    showOutOfStock={showOutOfStock}
                  />
                  {afterPlanner.length > 0 && (
                    <>
                      <ShopPlannerBanner />
                      <ProductGrid
                        products={afterPlanner}
                        layoutCol={layoutCol}
                        productStyle={productStyle}
                        isLoading={false}
                        showOutOfStock={showOutOfStock}
                        indexOffset={beforePlanner.length}
                      />
                    </>
                  )}
                  {engage && <ShopBottleRequest initialQuery={searchQuery ?? ''} />}
                  {pageCount > 1 && (
                    <PaginationSection
                      pageCount={pageCount}
                      currentPage={activePage}
                      onPageChange={handlePageChange}
                      hrefBuilder={serverPaged ? serverPageHref : undefined}
                    />
                  )}
                </>
              ) : (
                <div className="text-center py-20 animate-fade-in">
                  <div className="inline-flex items-center justify-center w-20 h-20 bg-gray-100 rounded-full mb-6">
                    {EMPTY_CATEGORY_SVG}
                  </div>
                  <h3 className="text-2xl font-semibold text-gray-900 mb-3">No products match your filters</h3>
                  <p className="text-gray-600 mb-6 max-w-md mx-auto">Try adjusting or clearing some filters to see more results.</p>
                  <button
                    onClick={handleClearAll}
                    className="px-6 py-3 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 flex items-center gap-2 mx-auto"
                  >
                    {CLEAR_ALL_SVG}
                    Clear All Filters
                  </button>
                  {engage && <div className="text-left"><ShopBottleRequest initialQuery={searchQuery ?? ''} /></div>}
                </div>
              )}
            </div>
          )}
        </div>

        {!filters.brand && !filters.categoryType && (
          <RecentlyViewed layoutCol={layoutCol} />
        )}
        {engage && <ShopRecentBar />}
      </div>
    </>
  );
};

export default Shop;
