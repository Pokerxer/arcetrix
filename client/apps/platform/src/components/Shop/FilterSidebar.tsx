import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as Icon from 'react-icons/pi';
import { FilterState, FilterOptions, ProductCountFunctions } from '@/types/filter.types';
import FilterSection from './filters/FilterSection';
import SearchableFilterList from './filters/SearchableFilterList';
import CategoryFilterTree from './filters/CategoryFilterTree';
import PriceFilterSection from './filters/PriceFilterSection';
import AvailabilitySection from './filters/AvailabilitySection';
import MoreFiltersSection from './filters/MoreFiltersSection';
import VolumeSection from './filters/VolumeSection';
import FilterDrawer from './filters/FilterDrawer';
import { SidebarHeader, SidebarFooter } from './filters/SidebarChrome';
import { countFacetFilters } from './filters/filterCounts';

interface FilterSidebarProps extends ProductCountFunctions {
  open: boolean;
  onClose: () => void;
  filters: FilterState;
  updateFilter: (key: keyof FilterState, value: any) => void;
  data: any[];
  filterOptions: FilterOptions;
  isLoading?: boolean;
  onClearAllFilters?: () => void;
  onApplyFilters?: (filters: FilterState) => void;
}

type ToggleHandler = (value: string) => void;

const arrayOrSingle = (value: string | string[] | null): string[] =>
  value == null ? [] : Array.isArray(value) ? value : [value];

const labelOf = (labels: Record<string, string>, value: string) =>
  labels[value] ?? value.replace(/[-_]/g, ' ');

/**
 * Filter drawer (audit item 8): primary groups — Availability, Category
 * (parent-grouped, progressively disclosed), Bottle size, Price, Brands (A–Z)
 * — first; everything else collapsed under "More filters". All state is
 * pending-until-Apply; the URL is written by the Shop's apply/update handlers.
 */
const FilterSidebar: React.FC<FilterSidebarProps> = ({
  open,
  onClose,
  filters,
  updateFilter,
  filterOptions,
  getCountByBrand,
  getCountByOriginCountry,
  getCountByCategoryType,
  getCountBySubCategoryType,
  getCountByFlavorCategory,
  isLoading = false,
  onClearAllFilters,
  onApplyFilters,
}) => {
  const [pendingFilters, setPendingFilters] = useState<FilterState>(filters);
  const [priceRange, setPriceRange] = useState([
    filters.priceRange?.min ?? filterOptions.priceRange?.min ?? 0,
    filters.priceRange?.max ?? filterOptions.priceRange?.max ?? 100000
  ]);
  const taxonomy = filterOptions.facetTaxonomy;
  const facetLabels = taxonomy?.labels ?? {};
  const priceBounds = {
    min: filterOptions.priceRange?.min ?? 0,
    max: filterOptions.priceRange?.max ?? 100000,
  };

  // Sync pendingFilters with filters when the drawer opens
  useEffect(() => {
    if (open) {
      setPendingFilters(filters);
      setPriceRange([filters.priceRange?.min ?? priceBounds.min, filters.priceRange?.max ?? priceBounds.max]);
    }
  }, [open, filters, priceBounds.min, priceBounds.max]);

  // Update price range when filters change externally
  useEffect(() => {
    setPriceRange([filters.priceRange?.min ?? priceBounds.min, filters.priceRange?.max ?? priceBounds.max]);
  }, [filters.priceRange?.min, filters.priceRange?.max, priceBounds.min, priceBounds.max]);

  // ── Toggle helpers (array facets) ─────────────────────────────────────────
  const toggleArrayValue = (key: 'brand' | 'originCountry' | 'categoryType' | 'subCategoryType' | 'flavorCategory', value: string) => {
    setPendingFilters((prev) => {
      const current = prev[key];
      let next: string[] | null;
      if (Array.isArray(current)) {
        next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
      } else if (current === value) {
        next = null;
      } else {
        next = current ? [current as string, value] : [value];
      }
      return { ...prev, [key]: next };
    });
  };

  const handleBrandChange: ToggleHandler = (brand) => toggleArrayValue('brand', brand);
  const handleCategoryTypeClick: ToggleHandler = (v) => toggleArrayValue('categoryType', v);
  const handleSubCategoryTypeClick: ToggleHandler = (v) => toggleArrayValue('subCategoryType', v);
  const handleOriginCountryClick: ToggleHandler = (v) => toggleArrayValue('originCountry', v);
  const handleFlavorCategoryClick: ToggleHandler = (v) => toggleArrayValue('flavorCategory', v);

  const handlePriceAfterChange = (values: number | number[]) => {
    if (Array.isArray(values)) {
      setPendingFilters(prev => ({ ...prev, priceRange: { min: values[0], max: values[1] } }));
    }
  };

  const handlePriceInputChange = (min: number, max: number) => {
    setPriceRange([min, max]);
    setPendingFilters(prev => ({ ...prev, priceRange: { min, max } }));
  };

  const handlePricePresetClick = (preset: { label: string; min: number; max: number }) => {
    setPriceRange([preset.min, preset.max]);
    setPendingFilters(prev => ({ ...prev, priceRange: { min: preset.min, max: preset.max } }));
  };

  const handleClearPrice = () => {
    setPriceRange([priceBounds.min, priceBounds.max]);
    setPendingFilters(prev => ({ ...prev, priceRange: { min: priceBounds.min, max: priceBounds.max } }));
  };

  const handleClearAll = useCallback(() => {
    if (onClearAllFilters) {
      onClearAllFilters();
      return;
    }
    setPendingFilters({
      size: null,
      color: null,
      brand: null,
      originCountry: null,
      categoryType: null,
      subCategoryType: null,
      flavorCategory: null,
      minRating: null,
      showOnlySale: false,
      priceRange: filterOptions.priceRange,
      abvRange: null,
      volumeRange: null,
      sortOption: '',
      inStockOnly: true,
    });
    setPriceRange([priceBounds.min, priceBounds.max]);
  }, [onClearAllFilters, filterOptions.priceRange, priceBounds.min, priceBounds.max]);

  const handleApplyFilters = useCallback(() => {
    if (onApplyFilters) {
      onApplyFilters(pendingFilters);
    } else if (updateFilter) {
      // Fallback: build URL manually since updateFilter updates one at a time
      Object.entries(pendingFilters).forEach(([key, value]) => {
        updateFilter(key as keyof FilterState, value);
      });
    }
    // Delay closing to ensure navigation completes
    setTimeout(() => {
      onClose();
    }, 100);
  }, [pendingFilters, onApplyFilters, updateFilter, onClose]);

  const hasPendingChanges = useMemo(() => {
    return JSON.stringify(pendingFilters) !== JSON.stringify(filters);
  }, [pendingFilters, filters]);

  const pendingFiltersCount = useMemo(
    () => countFacetFilters(pendingFilters, filterOptions.priceRange),
    [pendingFilters, filterOptions.priceRange],
  );
  const activeFiltersCount = useMemo(
    () => countFacetFilters(filters, filterOptions.priceRange),
    [filters, filterOptions.priceRange],
  );

  const isPriceFiltered = priceRange[0] !== priceBounds.min ||
                         priceRange[1] !== priceBounds.max;

  // "More filters" badge: everything that lives inside the collapsed panel.
  const moreFiltersActive =
    arrayOrSingle(filters.originCountry).length +
    arrayOrSingle(filters.flavorCategory).length +
    (filters.minRating ? 1 : 0) +
    (filters.abvRange ? 1 : 0) +
    (filters.showOnlySale ? 1 : 0);

  const hasCategories = taxonomy
    ? taxonomy.groups.length > 0
    : filterOptions.categoryType.length > 0;

  return (
    <FilterDrawer
      open={open}
      onClose={onClose}
      header={
        <SidebarHeader
          activeFiltersCount={activeFiltersCount}
          pendingFiltersCount={pendingFiltersCount}
          hasPendingChanges={hasPendingChanges}
          onClearAll={handleClearAll}
          onClose={onClose}
        />
      }
      footer={
        <SidebarFooter
          pendingFiltersCount={pendingFiltersCount}
          hasPendingChanges={hasPendingChanges}
          onClearAll={handleClearAll}
          onApply={handleApplyFilters}
        />
      }
    >
      {/* Primary groups first, advanced collapsed */}
      {/* Availability: in-stock + delivery destination */}
      <FilterSection
                  title="Availability"
                  icon={<Icon.PiCube size={20} />}
                  badge={pendingFilters.inStockOnly === false || pendingFilters.sortOption ? 1 : undefined}
                  isLoading={isLoading}
                >
                  <AvailabilitySection
                    inStockOnly={pendingFilters.inStockOnly}
                    onToggleInStock={() => setPendingFilters(prev => ({ ...prev, inStockOnly: !prev.inStockOnly }))}
                    sortOption={pendingFilters.sortOption}
                    onToggleNearest={() => setPendingFilters(prev => ({
                      ...prev,
                      sortOption: prev.sortOption === 'nearest' ? '' : 'nearest',
                    }))}
                  />
                </FilterSection>

                {/* Category: hierarchical (taxonomy) or flat legacy list */}
                {hasCategories && (
                  <FilterSection
                    title="Category"
                    icon={<Icon.PiGridFour size={20} />}
                    badge={arrayOrSingle(pendingFilters.categoryType).length + arrayOrSingle(pendingFilters.subCategoryType).length || undefined}
                    isLoading={isLoading}
                  >
                    {taxonomy ? (
                      <CategoryFilterTree
                        groups={taxonomy.groups}
                        labels={facetLabels}
                        selected={pendingFilters.categoryType}
                        applied={filters.categoryType}
                        selectedSubs={pendingFilters.subCategoryType}
                        appliedSubs={filters.subCategoryType}
                        getCountByCategory={getCountByCategoryType}
                        getCountBySubCategory={getCountBySubCategoryType}
                        onToggleCategory={handleCategoryTypeClick}
                        onToggleSubCategory={handleSubCategoryTypeClick}
                      />
                    ) : (
                      <>
                        <SearchableFilterList title="Categories" options={filterOptions.categoryType}
                          selected={pendingFilters.categoryType} applied={filters.categoryType}
                          onToggle={handleCategoryTypeClick} getCount={getCountByCategoryType}
                          formatLabel={value => labelOf(facetLabels, value)} />
                        {filterOptions.subCategoryType.length > 0 && (
                          <div className="mt-4">
                            <SearchableFilterList title="Subcategories" options={filterOptions.subCategoryType}
                              selected={pendingFilters.subCategoryType} applied={filters.subCategoryType}
                              onToggle={handleSubCategoryTypeClick} getCount={getCountBySubCategoryType}
                              formatLabel={value => labelOf(facetLabels, value)} />
                          </div>
                        )}
                      </>
                    )}
                  </FilterSection>
                )}

                {/* Bottle size / Volume */}
                {(filterOptions.size.length > 0 || filterOptions.volumes.length > 0) && (
                  <FilterSection
                    title="Bottle size"
                    icon={<Icon.PiDrop size={20} />}
                    badge={pendingFilters.size || pendingFilters.volumeRange ? 1 : undefined}
                    isLoading={isLoading}
                  >
                    <VolumeSection
                      volumes={filterOptions.volumes}
                      sizes={filterOptions.size}
                      pending={pendingFilters}
                      applied={filters}
                      onChange={(update) => setPendingFilters(prev => ({ ...prev, ...update }))}
                    />
                  </FilterSection>
                )}

                {/* Price */}
                <FilterSection
                  title="Price"
                  icon={<Icon.PiCurrencyDollar size={20} />}
                  badge={isPriceFiltered ? 1 : undefined}
                  isLoading={isLoading}
                >
                  <PriceFilterSection
                    priceRange={[priceRange[0], priceRange[1]]}
                    onSlide={(values) => { if (Array.isArray(values)) setPriceRange(values); }}
                    onSlideComplete={handlePriceAfterChange}
                    onPreset={handlePricePresetClick}
                    onInputChange={handlePriceInputChange}
                    onClear={handleClearPrice}
                    bounds={priceBounds}
                    isFiltered={isPriceFiltered}
                  />
                </FilterSection>

                {/* Brands — A–Z letter sections when the taxonomy is available */}
                {filterOptions.brand.length > 0 && (
                  <FilterSection
                    title="Brands"
                    icon={<Icon.PiBuildingApartment size={20} />}
                    badge={arrayOrSingle(pendingFilters.brand).length || undefined}
                    isLoading={isLoading}
                  >
                    <SearchableFilterList title="Brands" options={filterOptions.brand}
                      selected={pendingFilters.brand} applied={filters.brand}
                      onToggle={handleBrandChange} getCount={getCountByBrand}
                      formatLabel={value => labelOf(facetLabels, value)}
                      letterSections={Boolean(taxonomy)} />
                  </FilterSection>
                )}

                {/* Everything else, collapsed by default */}
                <FilterSection
                  title="More filters"
                  icon={<Icon.PiFaders size={20} />}
                  defaultOpen={false}
                  badge={moreFiltersActive || undefined}
                  isLoading={isLoading}
                >
                  <MoreFiltersSection
                    filterOptions={filterOptions}
                    pending={pendingFilters}
                    applied={filters}
                    getCountByOriginCountry={getCountByOriginCountry}
                    getCountByFlavorCategory={getCountByFlavorCategory}
                    onOriginToggle={handleOriginCountryClick}
                    onFlavorToggle={handleFlavorCategoryClick}
                    onAbvSelect={(range) => setPendingFilters(prev => ({ ...prev, abvRange: range }))}
                    onRatingSelect={(rating) => setPendingFilters(prev => ({ ...prev, minRating: prev.minRating === rating ? null : rating }))}
                    onSaleToggle={(checked) => setPendingFilters(prev => ({ ...prev, showOnlySale: checked }))}
                    labels={facetLabels}
                  />
                </FilterSection>
    </FilterDrawer>
  );
};

export default FilterSidebar;
