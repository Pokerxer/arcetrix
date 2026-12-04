'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react';
import type {
  DraggableAttributes,
  DraggableSyntheticListeners,
} from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  PiCheck,
  PiDotsSixVertical,
  PiMagnifyingGlass,
  PiPlus,
  PiTrash,
  PiX,
} from 'react-icons/pi';
import type { useBusinessResource } from './business-api';

type Call = ReturnType<typeof useBusinessResource>['call'];

/** Inputs in the order-lines grid read as plain values until hovered or
 *  focused, matching the Sales/Purchases line editor. */
export const lineInput =
  'block w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-2 text-sm tabular-nums ' +
  'hover:border-gray-200 focus:border-gray-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20 ' +
  'read-only:hover:border-transparent disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-red-400';
/** Computed values (packs, totals) sit in a filled read-only box. */
export const lineValueBox =
  'flex min-h-10 min-w-0 items-center break-words rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm font-semibold tabular-nums';
export const lineLabel = 'block px-2 text-xs font-medium text-gray-600';
export const lineIconButton =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40';

export type CatalogueProduct = {
  _id: string;
  name: string;
  sku?: string;
  image?: string;
};

/** Sortable wrapper: renders the drag handle and hands it to the row. */
export function SortableLine({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled?: boolean;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'relative z-10 bg-white shadow-lg' : undefined}
    >
      {children(
        <DragHandle
          attributes={attributes}
          listeners={listeners}
          disabled={disabled}
        />
      )}
    </div>
  );
}

function DragHandle({
  attributes,
  listeners,
  disabled,
}: {
  attributes: DraggableAttributes;
  listeners?: DraggableSyntheticListeners;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label="Move line"
      title="Drag or use the arrow keys to reorder"
      disabled={disabled}
      className="flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-gray-300 hover:text-gray-500 active:cursor-grabbing disabled:cursor-default disabled:opacity-40"
      {...attributes}
      {...listeners}
    >
      <PiDotsSixVertical className="size-4" aria-hidden />
    </button>
  );
}

export function LineNumber({ value }: { value: number }) {
  return (
    <span
      role="img"
      aria-label={`Line ${value}`}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold tabular-nums text-gray-700"
    >
      {value}
    </span>
  );
}

/** A section heading or note row. Text saves when the field loses focus or on
 *  Enter (sections); Escape restores the saved text. */
export function PresentationLine({
  type,
  text,
  handle,
  editable,
  busy,
  onSave,
  onRemove,
}: {
  type: 'section' | 'note';
  text: string;
  handle?: ReactNode;
  editable: boolean;
  busy: boolean;
  onSave: (text: string) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);
  const commit = () => {
    const next = draft.trim();
    if (!next) setDraft(text);
    else if (next !== text) onSave(next);
  };
  const label = type === 'section' ? 'Section title' : 'Note';
  return (
    <div
      className={`flex items-start gap-2 px-3 py-2 sm:px-4 ${type === 'section' ? 'bg-gray-50' : ''}`}
    >
      {handle}
      {editable ? (
        type === 'section' ? (
          <input
            aria-label={label}
            className={`${lineInput} font-semibold`}
            maxLength={200}
            value={draft}
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
              if (event.key === 'Escape') setDraft(text);
            }}
          />
        ) : (
          <textarea
            aria-label={label}
            rows={1}
            className={`${lineInput} resize-y italic text-gray-700`}
            maxLength={1000}
            value={draft}
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setDraft(text);
            }}
          />
        )
      ) : (
        <p
          className={`min-w-0 flex-1 whitespace-pre-wrap break-words px-2 py-2 text-sm ${type === 'section' ? 'font-semibold' : 'italic text-gray-700'}`}
        >
          {text}
        </p>
      )}
      {editable && (
        <button
          type="button"
          className={lineIconButton}
          aria-label={`Remove ${type}`}
          disabled={busy}
          onClick={onRemove}
        >
          <PiTrash className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** A new, unsaved section/note: focused on mount, saved on Enter or blur. */
export function DraftPresentationLine({
  type,
  busy,
  onSave,
  onCancel,
}: {
  type: 'section' | 'note';
  busy: boolean;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState('');
  const commit = () => (text.trim() ? onSave(text.trim()) : onCancel());
  const shared = {
    autoFocus: true,
    value: text,
    disabled: busy,
    placeholder: type === 'section' ? 'Section title' : 'Write a note',
    'aria-label': type === 'section' ? 'New section title' : 'New note',
  };
  return (
    <div
      className={`flex items-start gap-2 px-3 py-2 sm:px-4 ${type === 'section' ? 'bg-gray-50' : ''}`}
    >
      <span className="w-5 shrink-0" aria-hidden />
      {type === 'section' ? (
        <input
          {...shared}
          maxLength={200}
          className={`${lineInput} border-gray-200 font-semibold`}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            }
            if (event.key === 'Escape') onCancel();
          }}
        />
      ) : (
        <textarea
          {...shared}
          rows={2}
          maxLength={1000}
          className={`${lineInput} border-gray-200 italic`}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel();
          }}
        />
      )}
      <button
        type="button"
        className={lineIconButton}
        aria-label={`Discard new ${type}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onCancel}
      >
        <PiX className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function useCatalogueSearch(requestPath: string, call: Call, term: string) {
  const [result, setResult] = useState<{
    term: string;
    products?: CatalogueProduct[];
    error?: string;
  }>();
  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      call<CatalogueProduct[]>(
        `${requestPath}/catalogue?${new URLSearchParams({ q: term })}`,
        'GET',
        undefined,
        controller.signal
      )
        .then(({ data }) => {
          if (!controller.signal.aborted) setResult({ term, products: data });
        })
        .catch((error: Error) => {
          if (!controller.signal.aborted)
            setResult({ term, error: error.message });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [call, requestPath, term]);
  return result?.term === term ? result : undefined;
}

type DraftChoice = CatalogueProduct | { _id: ''; name: string; custom: true };

/** The empty "Search product…" row added by "Add a product". Choosing a
 *  catalogue product (or keeping the typed name as a custom line) adds it. */
export function DraftProductLine({
  number,
  requestPath,
  call,
  busy,
  onAdd,
  onCancel,
}: {
  number: number;
  requestPath: string;
  call: Call;
  busy: boolean;
  onAdd: (choice: { name: string; product?: string }) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState('');
  const term = query.trim();
  const current = useCatalogueSearch(requestPath, call, term);
  const custom: DraftChoice | null =
    term.length >= 2 ? { _id: '', name: term, custom: true } : null;
  return (
    <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
      <span className="w-5 shrink-0" aria-hidden />
      <LineNumber value={number} />
      <Combobox<DraftChoice | null>
        immediate
        value={null}
        disabled={busy}
        onChange={(choice) => {
          if (!choice) return;
          onAdd(
            'custom' in choice
              ? { name: choice.name }
              : { name: choice.name, product: choice._id }
          );
        }}
      >
        <div className="relative min-w-0 flex-1">
          <PiMagnifyingGlass
            aria-hidden
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <ComboboxInput
            autoFocus
            aria-label="Search product"
            placeholder="Search product…"
            maxLength={200}
            className={`${lineInput} pl-8`}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !query) onCancel();
            }}
          />
        </div>
        <ComboboxOptions
          anchor={{ to: 'bottom start', gap: 6, padding: 12 }}
          portal
          modal={false}
          className="z-[1000] max-h-72 w-[var(--input-width)] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl outline-none"
        >
          {term.length < 2 ? (
            <p role="status" className="p-3 text-sm text-gray-600">
              Enter at least two characters.
            </p>
          ) : (
            <>
              {current?.products?.map((product) => (
                <ComboboxOption
                  key={product._id}
                  value={product}
                  className="group flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm data-[focus]:bg-gray-100"
                >
                  <span className="min-w-0 break-words">
                    <span className="block font-medium">{product.name}</span>
                    {product.sku && (
                      <span className="block text-xs text-gray-500">
                        {product.sku}
                      </span>
                    )}
                  </span>
                  <PiCheck
                    aria-hidden
                    className="invisible size-4 text-brand group-data-[focus]:visible"
                  />
                </ComboboxOption>
              ))}
              {!current && (
                <p role="status" className="p-3 text-sm text-gray-600">
                  Searching catalogue…
                </p>
              )}
              {current?.error && (
                <p role="alert" className="p-3 text-sm text-red-700">
                  {current.error}
                </p>
              )}
              {custom && (
                <ComboboxOption
                  value={custom}
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border-t border-gray-100 px-3 py-2 text-sm text-gray-800 data-[focus]:bg-gray-100"
                >
                  <PiPlus
                    aria-hidden
                    className="size-4 shrink-0 text-gray-500"
                  />{' '}
                  Add “{custom.name}” as a custom line
                </ComboboxOption>
              )}
            </>
          )}
        </ComboboxOptions>
      </Combobox>
      <button
        type="button"
        className={lineIconButton}
        aria-label="Discard new product line"
        onClick={onCancel}
      >
        <PiTrash className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/** "Catalogue": search, tick several products, add them as lines at once. */
export function CataloguePicker({
  requestPath,
  call,
  busy,
  onAdd,
  onClose,
}: {
  requestPath: string;
  call: Call;
  busy: boolean;
  onAdd: (products: CatalogueProduct[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Map<string, CatalogueProduct>>(
    new Map()
  );
  const term = query.trim();
  const current = useCatalogueSearch(requestPath, call, term);
  const toggle = (product: CatalogueProduct) =>
    setPicked((previous) => {
      const next = new Map(previous);
      if (next.has(product._id)) next.delete(product._id);
      else next.set(product._id, product);
      return next;
    });
  return (
    <section
      aria-label="Catalogue"
      className="space-y-3 border-t border-gray-100 bg-gray-50/60 px-3 py-3 sm:px-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Catalogue</h4>
        <button
          type="button"
          className={lineIconButton}
          aria-label="Close catalogue"
          onClick={onClose}
        >
          <PiX className="size-4" aria-hidden />
        </button>
      </div>
      <div className="relative">
        <PiMagnifyingGlass
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          autoFocus
          type="search"
          aria-label="Search the catalogue"
          placeholder="Search by product name, SKU or barcode"
          maxLength={120}
          className="block w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-gray-300 focus:outline-none focus:ring-2 focus:ring-brand/20"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {term.length >= 2 &&
        (current?.products?.length ? (
          <ul className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {current.products.map((product) => (
              <li key={product._id}>
                <label className="flex h-full cursor-pointer items-center gap-3 rounded-lg border border-gray-200 bg-white p-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-red-50/60">
                  <input
                    type="checkbox"
                    className="shrink-0"
                    checked={picked.has(product._id)}
                    onChange={() => toggle(product)}
                  />
                  {product.image ? (
                    <img
                      src={product.image}
                      alt=""
                      className="size-10 shrink-0 rounded object-contain"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="size-10 shrink-0 rounded bg-gray-100"
                    />
                  )}
                  <span className="min-w-0 break-words">
                    <span className="block font-medium">{product.name}</span>
                    {product.sku && (
                      <span className="block text-xs text-gray-500">
                        {product.sku}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-sm text-gray-600">
            {current?.error ||
              (current
                ? 'No catalogue products match.'
                : 'Searching catalogue…')}
          </p>
        ))}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!picked.size || busy}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => onAdd([...picked.values()])}
        >
          Add {picked.size || ''} product{picked.size === 1 ? '' : 's'}
        </button>
        {!!picked.size && (
          <span className="text-sm text-gray-600">{picked.size} selected</span>
        )}
      </div>
    </section>
  );
}
