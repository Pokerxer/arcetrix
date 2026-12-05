import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import FilterSidebar from './FilterSidebar';
import { buildFacetTaxonomy } from './filters/filterTaxonomy';
import type { FilterOptions, FilterState } from '@/types/filter.types';

afterEach(cleanup);

// ── Fixtures ─────────────────────────────────────────────────────────────────
const taxonomy = buildFacetTaxonomy(
  [
    { slug: 'wine', name: 'Wine', type: 'wine' },
    { slug: 'scotch', name: 'Scotch', type: 'scotch' },
    { slug: 'soft-drinks', name: 'Soft Drinks', type: 'soft_drink' },
    // Non-beverage leftovers must never reach the sidebar (AGENTS.md).
    { slug: 'beauty-grooming', name: 'Beauty & Grooming', type: 'beauty' },
    { slug: 'home-living', name: 'Home & Living', type: 'home' },
  ],
  [
    { slug: 'red-wine', name: 'Red Wine', parent: { slug: 'wine', name: 'Wine' } },
    { slug: 'single-malt-scotch', name: 'Single Malt Scotch', parent: { slug: 'scotch', name: 'Scotch' } },
    // Duplicate data-entry variant collapses into the canonical value.
    { slug: 'blended-malt-scotch', name: 'Blended Malt Scotch', parent: { slug: 'scotch', name: 'Scotch' } },
    { slug: 'blended-malt-scotch-1', name: 'Blended Malt Scotch', parent: { slug: 'scotch', name: 'Scotch' } },
  ],
  [
    { name: 'Appleton Estate' },
    { name: 'Existing Brand' },
    // Trailing numeric suffix stripped from the display label.
    { name: 'Label 5' },
  ],
);

const filters: FilterState = {
  size: null, color: null, brand: ['Existing Brand'], originCountry: null,
  categoryType: null, subCategoryType: null, flavorCategory: null,
  priceRange: { min: 0, max: 10000 }, showOnlySale: false, sortOption: '',
  minRating: null, abvRange: null, volumeRange: null, inStockOnly: true,
};

const options: FilterOptions = {
  size: [], color: [],
  brand: taxonomy.brandGroups.flatMap((g) => g.options.map((o) => o.value)),
  originCountry: [],
  categoryType: taxonomy.groups.flatMap((g) => g.categories.map((c) => c.value)),
  subCategoryType: taxonomy.groups.flatMap((g) => g.subFamilies.flatMap((f) => f.options.map((o) => o.value))),
  flavorCategory: [], priceRange: { min: 0, max: 10000 }, abvRanges: [], volumes: [],
  facetTaxonomy: taxonomy,
};

// Deals-view fallback: no taxonomy, flat string facets (legacy behaviour).
const legacyOptions: FilterOptions = {
  ...options, facetTaxonomy: undefined,
  categoryType: ['wine', 'soft-drink'], subCategoryType: ['red-wine', 'white-wine'],
  brand: ['Existing Brand', 'Appleton Estate'],
};

function setup(opts: FilterOptions = options) {
  const apply = vi.fn();
  render(<FilterSidebar open onClose={vi.fn()} filters={filters} updateFilter={vi.fn()} data={[]}
    filterOptions={opts} onApplyFilters={apply} getCountByBrand={() => 1} getCountByCategoryType={() => 1}
    getCountBySubCategoryType={() => 1} getCountByOriginCountry={() => 0} getCountByFlavorCategory={() => 0} />);
  return apply;
}

// ── Drawer layering (regression guard) ───────────────────────────────────────
it('keeps the drawer and backdrop above the floating support launcher', () => {
  setup();
  const dialog = screen.getByRole('dialog', { name: 'Product filters' });
  const backdrop = document.querySelector('[aria-hidden="true"].fixed');
  expect(backdrop).toBeTruthy();
  // Support uses z-index 55; neither modal layer may leave it interactive.
  expect(Number(getComputedStyle(backdrop!).zIndex)).toBeGreaterThan(55);
  expect(Number(getComputedStyle(dialog).zIndex)).toBeGreaterThan(Number(getComputedStyle(backdrop!).zIndex));
});

// ── Progressive disclosure: parent groups ────────────────────────────────────
it('renders parent beverage groups collapsed and discloses categories on demand', () => {
  setup();
  // Retail leftovers are excluded from the drink-shop filters entirely.
  expect(screen.queryByText('Beauty & Grooming')).toBeNull();
  expect(screen.queryByText('Home & Living')).toBeNull();

  const wineGroup = screen.getByRole('button', { name: /Wine/ });
  expect(wineGroup.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('checkbox', { name: 'Red Wine' })).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'Wine' })).toBeNull();

  fireEvent.click(wineGroup);
  expect(wineGroup.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('checkbox', { name: 'Wine' })).toBeTruthy();
  // Subcategories still hidden until the parent category is selected/expanded.
  expect(screen.queryByRole('checkbox', { name: 'Red Wine' })).toBeNull();
});

it('reveals subcategories only after the parent category is expanded', () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: /Spirits/ }));
  expect(screen.getByRole('checkbox', { name: 'Scotch' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Single Malt Scotch' })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Show types in Scotch' }));
  expect(screen.getByRole('checkbox', { name: 'Single Malt Scotch' })).toBeTruthy();
});

it('collapses duplicate facet values into one labelled filter', () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: /Spirits/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Show types in Scotch' }));
  // Two DB documents ("blended-malt-scotch", "blended-malt-scotch-1"),
  // one filter value with the numeric suffix stripped.
  expect(screen.getAllByRole('checkbox', { name: 'Blended Malt Scotch' })).toHaveLength(1);
});

it('checks a category and applies its canonical value', () => {
  const apply = setup();
  fireEvent.click(screen.getByRole('button', { name: /Wine/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Wine' }));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Apply Filters/ }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ categoryType: ['wine'] }));
});

// ── Brands: A–Z with counts and label hygiene ────────────────────────────────
it('groups brands alphabetically and strips numeric suffixes from labels', () => {
  setup();
  expect(screen.getByRole('group', { name: 'A brands' })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'L brands' })).toBeTruthy();
  // "Label 5" is data-entry junk — display as "Label".
  expect(screen.getByRole('checkbox', { name: 'Label' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Label 5' })).toBeNull();
});

it('searches brands within the letter sections without applying until Apply is pressed', () => {
  const apply = setup();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search brands' }), { target: { value: 'appleton' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /Appleton Estate/ }));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Apply Filters/ }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ brand: ['Existing Brand', 'Appleton Estate'] }));
});

// ── Availability: in-stock + delivery ────────────────────────────────────────
it('toggles in-stock-only off through the availability group', () => {
  const apply = setup();
  fireEvent.click(screen.getByRole('checkbox', { name: 'In stock only' }));
  fireEvent.click(screen.getByRole('button', { name: /Apply Filters/ }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ inStockOnly: false }));
});

// ── Collapse / persistence ───────────────────────────────────────────────────
it('collapses a section accessibly and preserves its pending choices when reopened', () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: /Soft Drinks & Mixers/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Soft Drinks' }));
  fireEvent.click(screen.getByRole('button', { name: /^Category/ }));
  expect(screen.queryByRole('checkbox', { name: 'Soft Drinks' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Category/ }));
  expect((screen.getByRole('checkbox', { name: 'Soft Drinks' }) as HTMLInputElement).checked).toBe(true);
});

it('auto-opens the group holding an applied selection', () => {
  const appliedFilters: FilterState = { ...filters, categoryType: ['wine'] };
  render(<FilterSidebar open onClose={vi.fn()} filters={appliedFilters} updateFilter={vi.fn()} data={[]}
    filterOptions={options} onApplyFilters={vi.fn()} getCountByBrand={() => 1}
    getCountByCategoryType={() => 1} getCountBySubCategoryType={() => 1}
    getCountByOriginCountry={() => 0} getCountByFlavorCategory={() => 0} />);
  const wineGroup = screen.getByRole('button', { name: /^Wine/ });
  expect(wineGroup.getAttribute('aria-expanded')).toBe('true');
  expect((screen.getByRole('checkbox', { name: 'Wine' }) as HTMLInputElement).checked).toBe(true);
});

// ── Legacy fallback (deals view: whole catalogue held locally) ────────────────
it('falls back to the flat facet lists when no taxonomy is available', () => {
  setup(legacyOptions);
  expect(screen.getByRole('searchbox', { name: 'Search categories' })).toBeTruthy();
  expect(screen.getByRole('searchbox', { name: 'Search subcategories' })).toBeTruthy();
  expect(screen.queryByRole('searchbox', { name: 'Search origin countries' })).toBeNull();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search subcategories' }), { target: { value: 'white wine' } });
  fireEvent.click(within(screen.getByRole('region', { name: 'Subcategories options' }))
    .getByRole('checkbox', { name: /white wine/i }));
});
