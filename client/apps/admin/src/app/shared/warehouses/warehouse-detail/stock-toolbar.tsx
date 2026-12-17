'use client';

// app/shared/warehouses/warehouse-detail/stock-toolbar.tsx
// Multi-term search, status filter, result count and the grid/table toggle.
//
// Search: type a name and press Enter → it becomes a chip and the box clears,
// ready for the next product. Lines matching ANY chip are shown (see
// stock-filters.ts). Text still being typed filters live too (debounced).
// Backspace in an empty box removes the last chip; pasting "a, b, c" and
// pressing Enter adds three chips. Chips are URL-synced by the parent (`q`).

import { useEffect, useRef, useState } from 'react';
import {
  PiMagnifyingGlass,
  PiX,
  PiFunnelBold,
  PiSquaresFourBold,
  PiRowsBold,
} from 'react-icons/pi';
import { addTerms, STATUS_FILTERS, type StatusFilter } from './stock-filters';

export type DetailView = 'grid' | 'table';

export default function StockToolbar({
  terms,
  onTermsChange,
  onLiveQueryChange,
  filter,
  onFilterChange,
  view,
  onViewChange,
  shownCount,
  totalCount,
}: {
  terms: string[];
  onTermsChange: (terms: string[]) => void;
  /** Debounced text still in the box (not yet a chip). */
  onLiveQueryChange: (q: string) => void;
  filter: StatusFilter;
  onFilterChange: (f: StatusFilter) => void;
  view: DetailView;
  onViewChange: (v: DetailView) => void;
  shownCount: number;
  totalCount: number;
}) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => onLiveQueryChange(draft), 250);
    return () => clearTimeout(t);
  }, [draft, onLiveQueryChange]);

  const commitDraft = () => {
    if (!draft.trim()) return;
    onTermsChange(addTerms(terms, draft));
    setDraft('');
    onLiveQueryChange('');
  };

  const removeTerm = (i: number) => {
    onTermsChange(terms.filter((_, j) => j !== i));
    inputRef.current?.focus();
  };

  const clearAll = () => {
    setDraft('');
    onLiveQueryChange('');
    onTermsChange([]);
    inputRef.current?.focus();
  };

  const hasSearch = terms.length > 0 || draft.length > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {/* Search box with chips */}
        <div
          className="relative flex min-h-[42px] min-w-[240px] flex-1 cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-gray-200 bg-white py-1.5 pl-10 pr-9 transition-all focus-within:border-[#b20202] focus-within:ring-2 focus-within:ring-[#b20202]/20 sm:max-w-xl"
          onClick={() => inputRef.current?.focus()}
        >
          <PiMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          {terms.map((t, i) => (
            <span
              key={`${t}-${i}`}
              className="inline-flex max-w-[180px] items-center gap-1 rounded-full bg-[#b20202]/10 py-0.5 pl-2.5 pr-1 text-xs font-semibold text-[#b20202]"
            >
              <span className="truncate" title={t}>
                {t}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeTerm(i);
                }}
                aria-label={`Remove search “${t}”`}
                className="rounded-full p-0.5 hover:bg-[#b20202]/15"
              >
                <PiX className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitDraft();
              } else if (e.key === 'Backspace' && !draft && terms.length) {
                removeTerm(terms.length - 1);
              } else if (e.key === 'Escape' && draft) {
                setDraft('');
              }
            }}
            onPaste={(e) => {
              // A pasted list (several lines) becomes chips straight away.
              const text = e.clipboardData.getData('text');
              if (text.trim().includes('\n')) {
                e.preventDefault();
                onTermsChange(addTerms(terms, draft + text));
                setDraft('');
              }
            }}
            placeholder={
              terms.length
                ? 'Add another product…'
                : 'Search product, SKU or size — Enter to add more'
            }
            aria-label="Search stock lines. Press Enter to add the term and search for another product."
            className="min-w-[140px] flex-1 border-0 bg-transparent p-1 text-sm text-gray-800 outline-none ring-0 focus:ring-0"
          />
          {hasSearch && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clearAll();
              }}
              aria-label="Clear search"
              title="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <PiX className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Status filter */}
        <label className="relative inline-flex items-center">
          <span className="sr-only">Status filter</span>
          <PiFunnelBold
            className={`pointer-events-none absolute left-3 h-4 w-4 ${
              filter ? 'text-[#b20202]' : 'text-gray-400'
            }`}
          />
          <select
            value={filter}
            onChange={(e) => onFilterChange(e.target.value as StatusFilter)}
            className={`rounded-xl border bg-white py-2.5 pl-9 pr-8 text-sm font-medium outline-none transition-all focus:border-[#b20202] focus:ring-2 focus:ring-[#b20202]/20 ${
              filter
                ? 'border-[#b20202]/40 text-[#b20202]'
                : 'border-gray-200 text-gray-700'
            }`}
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s.id || 'all'} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <span className="ml-auto text-sm text-gray-400">
          {shownCount} of {totalCount} lines
        </span>

        {/* View toggle */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-[#ece4d6] bg-white p-1">
          <button
            type="button"
            onClick={() => onViewChange('grid')}
            aria-pressed={view === 'grid'}
            title="Grid view"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              view === 'grid'
                ? 'bg-[#b20202] text-white shadow-sm'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
            }`}
          >
            <PiSquaresFourBold className="h-4 w-4" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => onViewChange('table')}
            aria-pressed={view === 'table'}
            title="Table view"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              view === 'table'
                ? 'bg-[#b20202] text-white shadow-sm'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
            }`}
          >
            <PiRowsBold className="h-4 w-4" />
            Table
          </button>
        </div>
      </div>

      {draft.trim() && (
        <p className="pl-1 text-xs text-gray-400">
          Press{' '}
          <kbd className="rounded border border-gray-200 bg-gray-50 px-1 font-sans">
            Enter
          </kbd>{' '}
          to keep “{draft.trim()}” and search for another product.
        </p>
      )}
    </div>
  );
}
