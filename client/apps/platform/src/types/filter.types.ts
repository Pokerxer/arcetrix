import type { FacetTaxonomy } from '@/components/Shop/filters/filterTaxonomy';

export interface FilterState {
  size: string | null;
  color: string | null;
  brand: string | string[] | null;
  originCountry: string | string[] | null;
  categoryType: string | string[] | null;
  subCategoryType: string | string[] | null;
  flavorCategory: string | string[] | null;
  priceRange: { min: number; max: number };
  showOnlySale: boolean;
  sortOption: string;
  minRating: number | null;
  abvRange: { min: number; max: number } | null;
  volumeRange: string | null;
  /** In-stock-only state (audit 8): false = also include out-of-stock products. */
  inStockOnly: boolean;
}

export interface FilterOptions {
  size: string[];
  color: string[];
  brand: string[];
  originCountry: string[];
  categoryType: string[];
  subCategoryType: string[];
  flavorCategory: string[];
  priceRange: { min: number; max: number };
  abvRanges: { min: number; max: number; label: string }[];
  volumes: string[];
  /**
   * Normalized category/subcategory/brand taxonomy (labels, parent groups,
   * dedupe maps) built from the catalog facet endpoint. Optional: views that
   * hold the whole catalogue locally (deals) and outages fall back to the
   * flat string arrays with on-the-fly labels.
   */
  facetTaxonomy?: FacetTaxonomy;
}

export interface SortOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ProductCountFunctions {
  getCountByBrand: (brand: string) => number;
  getCountByOriginCountry: (country: string) => number;
  getCountByCategoryType: (categoryType: string) => number;
  getCountBySubCategoryType: (subCategoryType: string) => number;
  getCountByFlavorCategory: (flavorCategory: string) => number;
}
