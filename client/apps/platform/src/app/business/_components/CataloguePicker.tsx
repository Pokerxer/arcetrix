'use client';

import { useEffect, useRef, useState } from 'react';
import { PiBooks, PiX } from 'react-icons/pi';
import { API_URL } from '@/lib/api';
import { BusinessSelect, Notice, businessButton, quietButton } from './BusinessUI';
import type { RequestItem } from './business-types';
import type { EditorItem } from './ProcurementItems';
import ProcurementCatalogueCard, { type CatalogueResult } from './ProcurementCatalogueCard';
import ProcurementCatalogueSearch, { catalogueSearchQuery } from './ProcurementCatalogueSearch';

interface CataloguePage {
  products: CatalogueResult[];
  pagination?: { totalPages?: number };
}

export default function CataloguePicker({ onAdd, lines, setLines, disabled }: {
  onAdd: (item: RequestItem) => void;
  lines: EditorItem[];
  setLines: (lines: EditorItem[]) => void;
  disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const search = catalogueSearchQuery(query);
  const key = JSON.stringify([search, sort, page, retry]);
  const [outcome, setOutcome] = useState<{ key: string; data?: CataloguePage; error?: boolean }>();
  const [lastAdded, setLastAdded] = useState('');

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ page: String(page), limit: '12', inStock: 'false' });
        if (search) {
          params.set('q', search);
          params.set('matchCatalogueTerms', 'true');
        }
        if (sort) params.set('sort', sort);
        const response = await fetch(`${API_URL}/api/products/search?${params}`, { signal: controller.signal, cache: 'no-store' });
        const body = await response.json();
        if (!response.ok || !body.success || !Array.isArray(body.data?.products)) throw new Error('Catalogue unavailable');
        if (!controller.signal.aborted) setOutcome({ key, data: body.data });
      } catch {
        if (!controller.signal.aborted) setOutcome({ key, error: true });
      }
    }, search ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, open, page, search, sort]);

  const current = outcome?.key === key ? outcome : undefined;
  const pages = current?.data?.pagination?.totalPages ?? 0;
  return <>
    <button type="button" className={quietButton} disabled={disabled} onClick={() => {
      dialog.current?.showModal();
      setLastAdded('');
      setOpen(true);
    }}><PiBooks aria-hidden /> Catalogue</button>
    <dialog ref={dialog} aria-labelledby="procurement-catalogue-heading" onClose={() => setOpen(false)}
      className="fixed inset-0 m-auto max-h-[100dvh] w-full max-w-5xl overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-950 shadow-xl backdrop:bg-black/50 open:flex open:flex-col sm:max-h-[90dvh] sm:w-[94vw]"
      onKeyDown={event => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
      }}>
      <header className="border-b border-zinc-200 p-4 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div><h2 id="procurement-catalogue-heading" className="text-xl font-semibold">Product catalogue</h2>
            <p className="mt-1 text-sm text-zinc-600">Browse and add products to your procurement request.</p></div>
          <button type="button" className={quietButton} aria-label="Close catalogue" onClick={() => dialog.current?.close()}><PiX aria-hidden /></button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <ProcurementCatalogueSearch value={query} onChange={value => { setQuery(value); setPage(1); }} />
          <BusinessSelect label="Sort products" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}>
            <option value="">Recommended</option><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option>
          </BusinessSelect>
        </div>
      </header>
      <div ref={results} className="min-h-0 flex-1 overflow-auto bg-zinc-50 p-3 sm:px-6">
        {!current && <p role="status" className="text-sm">Loading catalogue…</p>}
        {current?.error && <div className="space-y-3"><Notice error message="Catalogue search is temporarily unavailable." />
          <button type="button" className={quietButton} onClick={() => setRetry(value => value + 1)}>Retry catalogue</button></div>}
        {current?.data?.products.length === 0 && <p role="status" className="text-sm">No products found. Try another name or add a custom item from your request.</p>}
        {!!current?.data?.products.length && <ul className="grid grid-cols-2 items-start gap-2.5 sm:gap-3 lg:grid-cols-3">
          {current.data.products.map(product => <ProcurementCatalogueCard key={product._id} product={product}
            lines={lines.filter(line => line.product === product._id)} disabled={disabled} atLimit={lines.length >= 200}
            onChange={(key, quantity) => setLines(lines.map(line => line.editorKey === key ? { ...line, quantity } : line))}
            onRemove={key => setLines(lines.filter(line => line.editorKey !== key))}
            onAdd={item => {
              onAdd(item);
              setLastAdded(`Added ${item.quantity} × ${item.name}${item.size ? ` (${item.size})` : ''}.`);
            }} />)}
        </ul>}
      </div>
      <footer className="space-y-2 border-t border-zinc-200 p-4 sm:px-6">
        <p role="status" className="text-sm text-zinc-700">{lines.length} request {lines.length === 1 ? 'line' : 'lines'}{lastAdded && ` · ${lastAdded}`}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {pages > 1 && <nav aria-label="Catalogue pages" className="flex flex-wrap items-center gap-2">
            <button type="button" className={quietButton} disabled={page <= 1} onClick={() => { setPage(page - 1); results.current?.scrollTo?.(0, 0); }}>Previous</button>
            <span className="text-sm">Page {page} of {pages}</span>
            <button type="button" className={quietButton} disabled={page >= pages} onClick={() => { setPage(page + 1); results.current?.scrollTo?.(0, 0); }}>Next</button>
          </nav>}
          <button type="button" className={`ml-auto ${businessButton}`} onClick={() => dialog.current?.close()}>Back to request</button>
        </div>
      </footer>
    </dialog>
  </>;
}
