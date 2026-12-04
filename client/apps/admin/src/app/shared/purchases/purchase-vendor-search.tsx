'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { PiMagnifyingGlass, PiPlus, PiX } from 'react-icons/pi';
import { routes } from '@/config/routes';
import { vendorService } from '@/services/vendor.service';
import type { Vendor } from './types';

const INPUT_CLS =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-[#b20202] focus:outline-none focus:ring-2 focus:ring-[#b20202]/20';

function initials(name: string) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function paymentTermLabel(t: string) {
  return t.replace('_', ' ').replace('net', 'Net');
}

// ─── Vendor Search ────────────────────────────────────────────────────────────

export default function PurchaseVendorSearch({
  token,
  selected,
  onSelect,
  onClear,
}: {
  token: string;
  selected: Vendor | null;
  onSelect: (v: Vendor) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Vendor[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const firstResult = useRef<HTMLButtonElement>(null);
  const resultsId = useId();
  const term = query.trim();
  const hasSelection = selected !== null;

  useEffect(() => {
    if (!open || !token || hasSelection) return;
    const request = new AbortController();
    setLoading(true);
    setError(false);
    if (page === 1) {
      setResults([]);
      setHasMore(false);
    }
    const timer = setTimeout(
      async () => {
        try {
          const response = await vendorService.searchPage(
            term,
            token,
            page,
            request.signal
          );
          if (request.signal.aborted) return;
          setResults((previous) =>
            page === 1 ? response.vendors : [...previous, ...response.vendors]
          );
          setHasMore(response.hasMore);
        } catch {
          if (!request.signal.aborted) setError(true);
        } finally {
          if (!request.signal.aborted) setLoading(false);
        }
      },
      term && page === 1 ? 250 : 0
    );

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [attempt, hasSelection, open, page, term, token]);

  function close() {
    setOpen(false);
    setPage(1);
  }

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#b20202]/10 text-sm font-bold text-[#b20202]">
          {initials(selected.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">
            {selected.name}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {selected.email && (
              <span className="text-xs text-gray-500">{selected.email}</span>
            )}
            {selected.phone && (
              <span className="text-xs text-gray-500">{selected.phone}</span>
            )}
            {selected.paymentTerms && (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                {paymentTermLabel(selected.paymentTerms)}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
          title="Change vendor"
        >
          <PiX className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          input.current?.focus();
          close();
        }
      }}
    >
      <div className="relative">
        <PiMagnifyingGlass
          aria-hidden
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
        />
        <input
          ref={input}
          id="purchase-vendor"
          type="search"
          autoComplete="off"
          maxLength={100}
          aria-controls={open ? resultsId : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              if (open) firstResult.current?.focus();
              else setOpen(true);
            }
          }}
          placeholder="Search vendors…"
          className={`pl-9 ${INPUT_CLS}`}
        />
      </div>

      {open && (
        <div
          id={resultsId}
          className="absolute inset-x-0 z-20 mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
        >
          <div className="max-h-60 overflow-y-auto overscroll-contain">
            {results.map((vendor, index) => {
              const contact = [
                vendor.contactPerson?.name,
                vendor.email || vendor.contactPerson?.email,
                vendor.phone || vendor.contactPerson?.phone,
                vendor.address?.city || vendor.address?.state,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <button
                  key={vendor._id}
                  ref={index === 0 ? firstResult : undefined}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onSelect(vendor);
                    setQuery('');
                    close();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-gray-100 focus-visible:outline-none"
                >
                  <div
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#b20202]/10 text-xs font-bold text-[#b20202]"
                  >
                    {initials(vendor.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">
                      {vendor.name}
                    </span>
                    {contact && (
                      <span className="block truncate text-xs text-gray-500">
                        {contact}
                      </span>
                    )}
                  </div>
                  {vendor.paymentTerms && (
                    <span className="shrink-0 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600">
                      {paymentTermLabel(vendor.paymentTerms)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {loading ? (
            <p role="status" className="px-4 py-3 text-sm text-gray-500">
              {term ? 'Searching vendors…' : 'Loading vendors…'}
            </p>
          ) : error ? (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <p role="alert" className="text-red-700">
                Couldn’t load vendors.
              </p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="font-medium text-[#b20202]"
              >
                Retry
              </button>
            </div>
          ) : results.length === 0 ? (
            <p role="status" className="px-4 py-3 text-sm text-gray-500">
              {term
                ? `No vendors match “${term}”.`
                : 'No active vendors found.'}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between border-t border-gray-100">
            <a
              href={routes.eCommerce.purchaseVendors}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#b20202] hover:bg-gray-50"
            >
              <PiPlus aria-hidden className="h-4 w-4" />
              Add new vendor
            </a>
            {hasMore && !error && (
              <button
                type="button"
                disabled={loading}
                onClick={() => setPage((value) => value + 1)}
                className="px-4 py-2.5 text-sm font-medium text-gray-700 enabled:hover:bg-gray-50 disabled:opacity-50"
              >
                Load more vendors
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
