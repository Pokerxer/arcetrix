'use client';

import { useEffect, useState } from 'react';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { PiCheck, PiMagnifyingGlass, PiPencilSimple } from 'react-icons/pi';
import type { useBusinessResource } from './business-api';
import type { SourcingProduct } from './sourcing-types';
import { lineInput } from './order-line-rows';

const customKey = '__quoted_name__';

export default function SourcingProductSearch({ name, selected, quotedName, disabled, path, call, onSelect, onQuotedName }: {
  name: string;
  selected?: SourcingProduct;
  /** A staff-entered name for a product the catalogue does not list. */
  quotedName?: string;
  onQuotedName?: (name: string) => void;
  disabled: boolean;
  path: string;
  call: ReturnType<typeof useBusinessResource>['call'];
  onSelect: (product: SourcingProduct) => void;
}) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ term: string; products?: SourcingProduct[]; error?: string }>();
  const term = query.trim();

  useEffect(() => {
    if (disabled || term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ q: term });
      call<SourcingProduct[]>(`${path}/products?${params}`, 'GET', undefined, controller.signal).then(({ data }) => {
        if (!controller.signal.aborted) setResult({ term, products: data });
      }).catch((error: Error) => {
        if (!controller.signal.aborted) setResult({ term, error: error.message });
      });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [call, disabled, path, term]);

  const current = result?.term === term ? result : undefined;
  const custom = onQuotedName && term.length >= 2 && term.length <= 200 &&
    !current?.products?.some(product => product.name.trim().toLowerCase() === term.toLowerCase())
    ? { _id: customKey, name: term } : null;
  return <Combobox<SourcingProduct> by="_id" immediate disabled={disabled}
    value={selected ?? { _id: '', name: quotedName || name }}
    onClose={() => setQuery('')} onChange={product => {
      if (!product) return;
      if (product._id === customKey) onQuotedName?.(product.name);
      else onSelect(product);
    }}>
    <div className="relative">
      <PiMagnifyingGlass aria-hidden className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
      <ComboboxInput aria-label={`Search catalogue for ${name}`} displayValue={(product: SourcingProduct) => product.name}
        placeholder="Search product…" maxLength={120} className={`${lineInput} pl-8 font-medium`}
        onFocus={event => {
          setQuery(event.currentTarget.value);
          event.currentTarget.select();
        }}
        onChange={event => setQuery(event.target.value)} />
    </div>
    <ComboboxOptions anchor={{ to: 'bottom start', gap: 6, padding: 12 }} portal modal={false}
      className="z-[1000] max-h-64 w-[var(--input-width)] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl outline-none">
      {custom && <ComboboxOption value={custom}
        className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-800 data-[focus]:bg-gray-100">
        <PiPencilSimple aria-hidden className="size-4 shrink-0 text-gray-500" />
        <span className="min-w-0 break-words">Quote as “{custom.name}”<span className="block text-xs text-gray-500">Not in the catalogue — saved as this line&apos;s quoted name</span></span>
      </ComboboxOption>}
      {current?.products?.length ? current.products.map(product => (
        <ComboboxOption key={product._id} value={product}
          className="group flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm data-[focus]:bg-gray-100 data-[selected]:bg-red-50">
          <span className="min-w-0 break-words">
            <span className="block font-medium">{product.name}</span>
            {product.sku && <span className="block text-xs text-gray-500">{product.sku}</span>}
          </span>
          <PiCheck aria-hidden className="size-4 shrink-0 text-brand invisible group-data-[selected]:visible" />
        </ComboboxOption>
      )) : custom && current ? null : <p role="status" className="p-3 text-sm text-gray-600">
        {term.length < 2 ? 'Enter at least two characters.' : current?.error ||
          (current ? 'No matching products for this line.' : 'Searching catalogue…')}
      </p>}
    </ComboboxOptions>
  </Combobox>;
}
