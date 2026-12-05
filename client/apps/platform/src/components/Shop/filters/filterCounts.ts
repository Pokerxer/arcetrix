import type { FilterState } from '@/types/filter.types';

/**
 * Counts one filter state against the catalog price bounds — used for both
 * the applied and the pending (not yet applied) tally in the drawer header.
 * Price counts as a filter only when it differs from the offered bounds.
 */
export function countFacetFilters(
  state: FilterState,
  bounds: { min: number; max: number } | undefined,
): number {
  let count = 0;
  const boundMin = bounds?.min ?? 0;
  const boundMax = bounds?.max ?? 100000;
  const listLength = (value: string | string[] | null) =>
    value == null ? 0 : Array.isArray(value) ? value.length : 1;

  if (state.size) count++;
  if (listLength(state.brand) > 0) count++;
  if (listLength(state.originCountry) > 0) count++;
  if (listLength(state.categoryType) > 0) count++;
  if (listLength(state.subCategoryType) > 0) count++;
  if (listLength(state.flavorCategory) > 0) count++;
  if (state.minRating) count++;
  if ((state.priceRange?.min ?? 0) !== boundMin ||
      (state.priceRange?.max ?? 100000) !== boundMax) count++;
  if (state.showOnlySale) count++;
  if (state.abvRange) count++;
  if (state.volumeRange) count++;
  if (state.inStockOnly === false) count++;
  return count;
}
