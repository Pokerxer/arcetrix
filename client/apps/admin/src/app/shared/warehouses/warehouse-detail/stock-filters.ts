// app/shared/warehouses/warehouse-detail/stock-filters.ts
//
// Pure search / filter / pagination logic for the warehouse detail page.
//
// Search is MULTI-TERM: pressing Enter in the search box turns the typed text
// into a chip, and a line is shown when it matches ANY chip (or the text still
// being typed). So "jack" ⏎ "hennessy" ⏎ shows both products side by side.
// Text pasted with commas / new lines becomes one chip per item.
//
// Everything is client-side: GET /api/warehouses/:id/stock returns every line
// of the warehouse in one response, so filtering and paging never re-fetch.

import type { WarehouseStockRow } from '@/services/warehouseStock.service';
import {
  productNameOf,
  platformNameOf,
  sizeLabelOf,
  skuOf,
} from '../warehouse-ref-helpers';
import { belowReorderOf, statusOf } from './row-utils';

// ── Status filter ────────────────────────────────────────────────────────────

/** `low_out` is also toggled by the Low / Out stats card. */
export type StatusFilter =
  | ''
  | 'in_stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'low_out'
  | 'below_reorder';

export const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: '', label: 'All statuses' },
  { id: 'in_stock', label: 'In stock' },
  { id: 'low_stock', label: 'Low stock' },
  { id: 'out_of_stock', label: 'Out of stock' },
  { id: 'low_out', label: 'Low / Out' },
  { id: 'below_reorder', label: 'Below reorder point' },
];

export const filterLabelOf = (f: string): string =>
  STATUS_FILTERS.find((s) => s.id === f)?.label ?? '';

/** Unknown values from an old or hand-edited URL fall back to "all". */
export const parseStatusFilter = (v: string | null | undefined): StatusFilter =>
  STATUS_FILTERS.some((s) => s.id === v) ? (v as StatusFilter) : '';

export const matchesStatus = (
  r: WarehouseStockRow,
  filter: StatusFilter,
  lowStock?: number
): boolean => {
  if (!filter) return true;
  if (filter === 'below_reorder') return belowReorderOf(r);
  const s = statusOf(r, lowStock);
  if (filter === 'low_out') return s !== 'in_stock';
  return s === filter;
};

// ── Search terms ─────────────────────────────────────────────────────────────

const MAX_TERMS = 30;

/** Split typed / pasted text into terms: commas and new lines separate. */
export const splitTerms = (text: string): string[] =>
  text
    .split(/[,\n;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

/** Append new terms, case-insensitively de-duplicated, capped. */
export const addTerms = (existing: string[], text: string): string[] => {
  const seen = new Set(existing.map((t) => t.toLowerCase()));
  const out = [...existing];
  for (const t of splitTerms(text)) {
    if (out.length >= MAX_TERMS) break;
    if (seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out;
};

const haystackOf = (r: WarehouseStockRow): string =>
  [productNameOf(r), platformNameOf(r), skuOf(r), sizeLabelOf(r)].join(' ').toLowerCase();

/**
 * A term matches when EVERY word of it appears somewhere in the line's
 * name / SKU / size — so "jack 75" finds "Jack Daniel's … 75cl" even though
 * the words are not adjacent.
 */
export const matchesTerm = (r: WarehouseStockRow, term: string): boolean => {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = haystackOf(r);
  return words.every((w) => hay.includes(w));
};

/** No terms = everything matches; otherwise ANY term may match. */
export const matchesAnyTerm = (
  r: WarehouseStockRow,
  terms: string[]
): boolean => {
  const live = terms.map((t) => t.trim()).filter(Boolean);
  if (!live.length) return true;
  return live.some((t) => matchesTerm(r, t));
};

export const filterStockRows = (
  rows: WarehouseStockRow[],
  {
    terms,
    filter,
    lowStock,
  }: { terms: string[]; filter: StatusFilter; lowStock?: number }
): WarehouseStockRow[] =>
  rows.filter(
    (r) => matchesStatus(r, filter, lowStock) && matchesAnyTerm(r, terms)
  );

// ── Pagination ───────────────────────────────────────────────────────────────

export const PAGE_SIZES = [25, 50, 100, 200] as const;
export const DEFAULT_PAGE_SIZE = 50;

export const parsePageSize = (v: string | null | undefined): number => {
  const n = Number(v);
  return (PAGE_SIZES as readonly number[]).includes(n) ? n : DEFAULT_PAGE_SIZE;
};

export const parsePage = (v: string | null | undefined): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? n : 1;
};

export const pageCountOf = (total: number, perPage: number): number =>
  Math.max(1, Math.ceil(total / perPage));

export type PageSlice<T> = {
  items: T[];
  page: number; // clamped into range
  pageCount: number;
  from: number; // 1-based index of first item shown, 0 when empty
  to: number; // 1-based index of last item shown, 0 when empty
  total: number;
};

export const paginate = <T>(
  rows: T[],
  page: number,
  perPage: number
): PageSlice<T> => {
  const total = rows.length;
  const pageCount = pageCountOf(total, perPage);
  const p = Math.min(Math.max(1, page), pageCount);
  const start = (p - 1) * perPage;
  const items = rows.slice(start, start + perPage);
  return {
    items,
    page: p,
    pageCount,
    from: items.length ? start + 1 : 0,
    to: start + items.length,
    total,
  };
};

/**
 * Compact page-number list for the pager: first, last, and a window around
 * the current page, with `'…'` where pages are skipped.
 * e.g. (6, 20) → [1, '…', 5, 6, 7, '…', 20]
 */
export const pageWindow = (
  page: number,
  pageCount: number,
  radius = 1
): (number | '…')[] => {
  const keep = new Set<number>([1, pageCount]);
  for (let p = page - radius; p <= page + radius; p++) {
    if (p >= 1 && p <= pageCount) keep.add(p);
  }
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && p - prev > 2) out.push('…');
    out.push(p);
  });
  return out;
};
