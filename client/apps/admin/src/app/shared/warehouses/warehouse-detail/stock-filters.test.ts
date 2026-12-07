import { describe, expect, it } from 'vitest';
import type { WarehouseStockRow } from '@/services/warehouseStock.service';
import {
  addTerms,
  DEFAULT_PAGE_SIZE,
  filterStockRows,
  matchesAnyTerm,
  matchesStatus,
  pageWindow,
  paginate,
  parsePage,
  parsePageSize,
  parseStatusFilter,
  splitTerms,
} from './stock-filters';

const row = (
  name: string,
  over: Partial<WarehouseStockRow> = {},
  sku = 'SKU',
  size = '75cl'
): WarehouseStockRow =>
  ({
    _id: name,
    warehouse: 'w1',
    subProduct: { _id: `sp-${name}`, sku, product: { _id: 'p', name } },
    size: { _id: `sz-${name}`, size },
    currentQuantity: 50,
    reservedQuantity: 0,
    ...over,
  }) as WarehouseStockRow;

const jack = row("Jack Daniel's Old No. 7", {}, 'JD-75', '75cl');
const henny = row('Hennessy VS', {}, 'HEN-70', '70cl');
const monin = row('Monin Vanilla Syrup', { currentQuantity: 3 }, 'MON-1', '1L');
const empty = row('Baileys Original', { currentQuantity: 0 }, 'BAI-1', '1L');

describe('search terms', () => {
  it('splits pasted lists on commas, semicolons and new lines', () => {
    expect(splitTerms(' jack, hennessy\nmonin ;; ')).toEqual([
      'jack',
      'hennessy',
      'monin',
    ]);
  });

  it('adds terms without case-insensitive duplicates', () => {
    expect(addTerms(['Jack'], 'jack, Hennessy')).toEqual(['Jack', 'Hennessy']);
    expect(addTerms([], '   ')).toEqual([]);
  });

  it('matches ANY term, each term needing all of its words', () => {
    expect(matchesAnyTerm(jack, [])).toBe(true);
    expect(matchesAnyTerm(jack, ['hennessy', 'jack'])).toBe(true);
    expect(matchesAnyTerm(jack, ['jack 75'])).toBe(true); // name + size
    expect(matchesAnyTerm(jack, ['jack 70'])).toBe(false);
    expect(matchesAnyTerm(henny, ['hen-70'])).toBe(true); // SKU
  });

  it('filters several products at once', () => {
    const out = filterStockRows([jack, henny, monin, empty], {
      terms: ['jack', 'hennessy'],
      filter: '',
    });
    expect(out.map((r) => r._id)).toEqual([jack._id, henny._id]);
  });
});

describe('status filter', () => {
  it('parses unknown URL values to all', () => {
    expect(parseStatusFilter('bogus')).toBe('');
    expect(parseStatusFilter('out_of_stock')).toBe('out_of_stock');
  });

  it('matches each status', () => {
    expect(matchesStatus(jack, 'in_stock', 10)).toBe(true);
    expect(matchesStatus(monin, 'low_stock', 10)).toBe(true);
    expect(matchesStatus(empty, 'out_of_stock', 10)).toBe(true);
    expect(matchesStatus(jack, 'low_out', 10)).toBe(false);
    expect(matchesStatus(monin, 'low_out', 10)).toBe(true);
    const flagged = row('X', {
      flags: { belowReorder: true } as WarehouseStockRow['flags'],
    });
    expect(matchesStatus(flagged, 'below_reorder')).toBe(true);
    expect(matchesStatus(jack, 'below_reorder')).toBe(false);
  });

  it('combines status with search terms', () => {
    const out = filterStockRows([jack, henny, monin, empty], {
      terms: ['monin', 'jack'],
      filter: 'low_out',
      lowStock: 10,
    });
    expect(out.map((r) => r._id)).toEqual([monin._id]);
  });
});

describe('pagination', () => {
  const items = Array.from({ length: 120 }, (_, i) => i + 1);

  it('defaults to 50 per page and rejects odd sizes', () => {
    expect(DEFAULT_PAGE_SIZE).toBe(50);
    expect(parsePageSize(null)).toBe(50);
    expect(parsePageSize('37')).toBe(50);
    expect(parsePageSize('100')).toBe(100);
    expect(parsePage('0')).toBe(1);
    expect(parsePage('x')).toBe(1);
    expect(parsePage('3')).toBe(3);
  });

  it('slices pages and reports the visible range', () => {
    const p1 = paginate(items, 1, 50);
    expect(p1.items).toHaveLength(50);
    expect([p1.from, p1.to, p1.pageCount]).toEqual([1, 50, 3]);
    const p3 = paginate(items, 3, 50);
    expect(p3.items).toEqual(items.slice(100));
    expect([p3.from, p3.to]).toEqual([101, 120]);
  });

  it('clamps an out-of-range page (e.g. after a search shrinks results)', () => {
    const p = paginate(items, 9, 50);
    expect(p.page).toBe(3);
    const none = paginate([], 4, 50);
    expect([none.page, none.pageCount, none.from, none.to]).toEqual([
      1, 1, 0, 0,
    ]);
  });

  it('builds a compact page window', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
    expect(pageWindow(6, 20)).toEqual([1, '…', 5, 6, 7, '…', 20]);
    expect(pageWindow(3, 20)).toEqual([1, 2, 3, 4, '…', 20]);
  });
});
