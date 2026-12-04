'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from '@headlessui/react';
import { PiFunnel, PiX } from 'react-icons/pi';
import {
  CatalogueFilterChoices,
  CatalogueSort,
} from '../sales/sales-catalog-filters';
import {
  emptyFilters,
  type CatalogueFilters,
  type CataloguePage,
} from '../sales/sales-catalog-data';

export function activePurchaseCatalogueFilters(filters: CatalogueFilters) {
  return (
    filters.categories.length +
    (filters.subcategories?.length ?? 0) +
    filters.brands.length +
    filters.types.length +
    Number(filters.inStock)
  );
}

export default function PurchaseCatalogueFilterSidebar({
  filters,
  facets,
  onChange,
}: {
  filters: CatalogueFilters;
  facets: NonNullable<CataloguePage['facets']>;
  onChange: (filters: CatalogueFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = activePurchaseCatalogueFilters(filters);
  const subcategories = facets.subcategories ?? [];
  const visibleSubcategories = (categories: string[]) =>
    subcategories.filter(
      (option) =>
        categories.length === 0 ||
        !option.categoryId ||
        categories.includes(option.categoryId)
    );

  return (
    <>
      <button
        type="button"
        aria-label={active ? `Filters, ${active} active` : 'Filters'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${active ? 'border-brand/30 bg-red-50 text-brand' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
      >
        <PiFunnel aria-hidden="true" />
        Filters
        {active > 0 && (
          <span className="rounded bg-brand px-1.5 text-xs text-white">
            {active}
          </span>
        )}
      </button>
      <Dialog open={open} onClose={setOpen} className="relative z-[100]">
        <DialogBackdrop className="fixed inset-0 bg-gray-950/40" />
        <DialogPanel
          transition
          className="data-closed:translate-x-full fixed inset-y-0 right-0 flex w-full max-w-sm flex-col bg-white shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none"
        >
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-200 px-5 py-4">
            <DialogTitle className="text-base font-semibold text-gray-900">
              Catalogue filters
            </DialogTitle>
            <button
              data-autofocus
              type="button"
              aria-label="Close catalogue filters"
              onClick={() => setOpen(false)}
              className="grid size-10 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            >
              <PiX aria-hidden="true" />
            </button>
          </header>
          <div className="min-h-0 flex-1 divide-y divide-gray-200 overflow-y-auto overscroll-contain bg-gray-50 px-5">
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <label className="inline-flex min-h-10 items-center gap-2 text-xs font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={filters.inStock}
                  onChange={(event) =>
                    onChange({ ...filters, inStock: event.target.checked })
                  }
                  className="size-4 rounded border-gray-300 text-brand focus:ring-brand"
                />
                In stock only
              </label>
              <CatalogueSort
                value={filters.sort}
                onChange={(sort) => onChange({ ...filters, sort })}
              />
            </div>
            <div className="space-y-5 py-4">
              <CatalogueFilterChoices
                title="Categories"
                options={facets.categories}
                selected={filters.categories}
                onChange={(categories) => {
                  const allowed = new Set(
                    visibleSubcategories(categories).map((option) => option.id)
                  );
                  onChange({
                    ...filters,
                    categories,
                    subcategories: filters.subcategories?.filter((id) =>
                      allowed.has(id)
                    ),
                  });
                }}
              />
              <CatalogueFilterChoices
                title="Subcategories"
                options={visibleSubcategories(filters.categories)}
                selected={filters.subcategories ?? []}
                onChange={(selected) =>
                  onChange({ ...filters, subcategories: selected })
                }
              />
            </div>
            <div className="space-y-5 py-4">
              <CatalogueFilterChoices
                title="Brands"
                options={facets.brands}
                selected={filters.brands}
                onChange={(brands) => onChange({ ...filters, brands })}
              />
              <CatalogueFilterChoices
                title="Beverage types"
                options={facets.types}
                selected={filters.types}
                onChange={(types) => onChange({ ...filters, types })}
              />
            </div>
          </div>
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-200 px-5 py-4">
            <button
              type="button"
              disabled={!active}
              onClick={() => onChange({ ...emptyFilters, sort: filters.sort })}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-gray-700 enabled:hover:bg-gray-100 disabled:opacity-40"
            >
              Clear filters
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Done
            </button>
          </footer>
        </DialogPanel>
      </Dialog>
    </>
  );
}
