// app/shared/warehouses/warehouse-analysis-helpers.ts
//
// Reporting helpers for the /warehouses/analysis page. Mirrors the architecture
// of purchases-analytics-helpers.ts, but the data unit is a flat WarehouseStock
// line (StockRow) rather than a PurchaseOrder with nested items. Because each row
// is a single atom (its own "order" and its own "line"), per-row attribution is
// automatic — there's no multi-line PO to fan out across categories/brands.
import type { StockRow } from '@/services/warehouseStock.service';
import { flatRowSizeLabel } from '@/utils/size-variant-label';
import { CURRENCY_SYMBOLS } from '../purchases/types';
import { getCurrencyCode, getCurrencySymbol } from '@/lib/currency';

// ── Types ──────────────────────────────────────────────────────────────────────

export type GroupByKey =
  | 'warehouse'
  | 'product'
  | 'product_category'
  | 'subcategory'
  | 'brand'
  | 'size'
  | 'stock_status'
  | 'expiry';

export type Measure =
  | 'stock_value'
  | 'on_hand_qty'
  | 'available_qty'
  | 'reserved_qty'
  | 'sku_count'
  | 'line_count';

export type ChartType = 'bar' | 'line' | 'pie' | 'table';

export type ViewMode = 'graph' | 'pivot';

export type SortField = 'value' | 'label' | 'lines';

export interface SortCriterion {
  field: SortField;
  dir: 'asc' | 'desc';
}

export interface SavedSearch {
  id: string;
  name: string;
  filters: string[];
  groupBy: GroupByKey | null;
  groupBy2: GroupByKey | null;
  measure: Measure;
  /** v2: sort stack captured with the search (older saves omit it). */
  sortStack?: SortCriterion[];
  /** v2: chart type at save time (graph mode only). */
  chartType?: ChartType;
  /** v2: graph vs pivot. */
  viewMode?: ViewMode;
}

export interface CatItem {
  _id: string;
  name: string;
  parent?: string;
  level?: number;
}

export interface BrandItem {
  _id: string;
  name: string;
}

export interface ProdMeta {
  catId: string;
  catName: string;
  subCatId?: string;
  subCatName?: string;
  brandId: string;
  brandName: string;
}

export interface GroupRow {
  label: string;
  isoKey: string;
  value: number;
  // Number of stock lines in this bucket (surfaced as "lines" in the UI).
  orders: number;
  orderList: StockRow[];
}

export interface GroupRow2 {
  label: string;
  isoKey: string;
  __total__: number;
  orders: number;
  orderList: StockRow[];
  [seriesKey: string]: unknown;
}

// ── Constants ──────────────────────────────────────────────────────────────────

// Shared wine-label palette (kept in sync with purchases analytics).
export const PALETTE = [
  '#b20202', // maroon (brand)
  '#c8932c', // brass / gold
  '#3d6b5c', // deep teal-green
  '#5b7da0', // slate blue
  '#a8512e', // terracotta
  '#7d6b9e', // muted violet
  '#8a9b4f', // olive
  '#c46a6a', // dusty rose
  '#4a5d6e', // steel
  '#d9a05b', // amber
];

export const SAVED_KEY = 'dh-warehouse-analysis-searches';

export const FILTER_STATIC: { key: string; label: string }[] = [
  { key: 'in_stock', label: 'In Stock' },
  { key: 'low_stock', label: 'Low Stock' },
  { key: 'out_of_stock', label: 'Out of Stock' },
  { key: 'has_reserved', label: 'Has Reserved' },
  { key: 'expiring_soon', label: 'Expiring / Expired' },
];

export const GROUP_BY_ITEMS: { key: GroupByKey; label: string }[] = [
  { key: 'warehouse', label: 'Warehouse' },
  { key: 'product', label: 'Product' },
  { key: 'product_category', label: 'Product Category' },
  { key: 'subcategory', label: 'Subcategory' },
  { key: 'brand', label: 'Brand' },
  { key: 'size', label: 'Size' },
  { key: 'stock_status', label: 'Stock Status' },
  { key: 'expiry', label: 'Expiry Bucket' },
];

export const ALL_GROUP_ITEMS = [...GROUP_BY_ITEMS];

export const MEASURES: { key: Measure; label: string }[] = [
  { key: 'stock_value', label: 'Stock Value (cost)' },
  { key: 'on_hand_qty', label: 'On-hand Quantity' },
  { key: 'available_qty', label: 'Available Quantity' },
  { key: 'reserved_qty', label: 'Reserved Quantity' },
  { key: 'sku_count', label: 'SKU Count' },
  { key: 'line_count', label: 'Stock Line Count' },
];

export const IS_CURRENCY: Record<Measure, boolean> = {
  stock_value: true,
  on_hand_qty: false,
  available_qty: false,
  reserved_qty: false,
  sku_count: false,
  line_count: false,
};

// ── Row-level derived values ────────────────────────────────────────────────────

export function availableQty(r: StockRow): number {
  return Math.max(0, (r.currentQuantity || 0) - (r.reservedQuantity || 0));
}

/**
 * Carrying value of a stock line: the server's batch-based `stockValue`
 * (same figure the Inventory pages show), falling back to on-hand × the next
 * issue cost only for payloads that predate it.
 */
export function rowStockValue(r: StockRow): number {
  if (typeof r.stockValue === 'number' && Number.isFinite(r.stockValue)) return r.stockValue;
  return (r.currentQuantity || 0) * (r.costPrice || 0);
}

export type StockStatus = 'in' | 'low' | 'out';

export function stockStatus(r: StockRow): StockStatus {
  if (r.flags?.status)
    return r.flags.status === 'out_of_stock'
      ? 'out'
      : r.flags.status === 'low_stock'
        ? 'low'
        : 'in';
  if ((r.currentQuantity || 0) <= 0) return 'out';
  if ((r.minStockLevel || 0) > 0 && r.currentQuantity <= r.minStockLevel) return 'low';
  return 'in';
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  in: 'In Stock',
  low: 'Low Stock',
  out: 'Out of Stock',
};

export type ExpiryBucket = 'expired' | 'd30' | 'd90' | 'later' | 'none';

export const EXPIRY_LABEL: Record<ExpiryBucket, string> = {
  expired: 'Expired',
  d30: '≤ 30 days',
  d90: '31–90 days',
  later: '> 90 days',
  none: 'No Expiry',
};

/** One colour per status/expiry bucket everywhere (charts, pivot, widgets). */
export const STATUS_COLOR: Record<string, string> = {
  [STOCK_STATUS_LABEL.in]: '#3d6b5c',
  [STOCK_STATUS_LABEL.low]: '#c8932c',
  [STOCK_STATUS_LABEL.out]: '#b20202',
};
export const EXPIRY_COLOR: Record<string, string> = {
  [EXPIRY_LABEL.expired]: '#b20202',
  [EXPIRY_LABEL.d30]: '#a8512e',
  [EXPIRY_LABEL.d90]: '#c8932c',
  [EXPIRY_LABEL.later]: '#3d6b5c',
  [EXPIRY_LABEL.none]: '#a39e95',
};

// Ordering used wherever expiry buckets are displayed in a fixed sequence.
export const EXPIRY_ORDER: ExpiryBucket[] = ['expired', 'd30', 'd90', 'later', 'none'];

export function expiryBucket(r: StockRow, now = Date.now()): ExpiryBucket {
  if (!r.earliestExpiry) return 'none';
  const t = new Date(r.earliestExpiry).getTime();
  if (Number.isNaN(t)) return 'none';
  const days = (t - now) / 86400000;
  if (days < 0) return 'expired';
  if (days <= 30) return 'd30';
  if (days <= 90) return 'd90';
  return 'later';
}

// ── Formatting helpers ────────────────────────────────────────────────────────

export function fmtNaira(v: number): string {
  return `${getCurrencySymbol()}${v.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const SHORT_UNITS: [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
];

/** Up to three significant digits, trailing zeros trimmed. */
function sig3(n: number): string {
  const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
  return String(Number(n.toFixed(digits)));
}

/**
 * Compact magnitude for chart axes, data labels and KPI tiles: 1.22B, 93.1M,
 * 1.5K, 250. One scale everywhere so a bar label never reads "1220.0M" while
 * the KPI reads "2.5B", and 1,500 never rounds to "2K".
 */
export function fmtShort(v: number): string {
  if (!Number.isFinite(v) || v === 0) return '0';
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  // SHORT_UNITS is largest-first; -1 means below 1,000.
  let i = SHORT_UNITS.findIndex(([div]) => a >= div);
  if (i === -1) {
    const small = Number(a.toFixed(a >= 100 ? 0 : 2));
    if (small < 1000) return `${sign}${small}`;
    i = SHORT_UNITS.length - 1; // 999.6 rounds up to "1K"
  }
  let text = sig3(a / SHORT_UNITS[i][0]);
  // 999,999 would read "1000K": roll over to the next unit ("1M").
  if (Number(text) >= 1000 && i > 0) {
    i -= 1;
    text = sig3(a / SHORT_UNITS[i][0]);
  }
  return `${sign}${text}${SHORT_UNITS[i][1]}`;
}

export function fmtCompact(v: number): string {
  const s = fmtShort(v);
  return s.startsWith('-') ? `-${getCurrencySymbol()}${s.slice(1)}` : `${getCurrencySymbol()}${s}`;
}

/** Compact non-currency formatter for unit counts. */
export function fmtCount(v: number): string {
  return fmtShort(v);
}

export function fmtAxisVal(v: number, measure: Measure): string {
  return IS_CURRENCY[measure] ? fmtCompact(v) : fmtShort(v);
}

export function fmtMeasureVal(v: number, measure: Measure): string {
  if (Number.isNaN(v)) v = 0;
  return IS_CURRENCY[measure] ? fmtNaira(v) : Math.round(v).toLocaleString();
}

/** Compact data label — guards against NaN reaching a Recharts <LabelList>. */
export function fmtDataLabel(v: number, measure: Measure): string {
  if (!Number.isFinite(v)) return '';
  if (!IS_CURRENCY[measure]) return fmtShort(v);
  return Math.abs(v) >= 1_000_000 ? fmtCompact(v) : fmtNaira(v);
}

export function computeAvg(rows: { value: number }[]): number {
  if (rows.length === 0) return 0;
  return rows.reduce((s, r) => s + r.value, 0) / rows.length;
}

/** No date dimensions on this page — keys are already display-ready. */
export function formatG1Label(
  key: string,
  _dim: GroupByKey,
  keyLabels?: Record<string, string>,
): string {
  return keyLabels?.[key] ?? key;
}

// ── Size variant identity ───────────────────────────────────────────────────────
//
// CEO decision on record (docs/memory/pos-retail-accommodation.md, "/warehouses
// extension — 2026-11-06"): warehouse reporting keys each Size dimension bucket
// by the exact Size ID; presentation goes through the shared full label.
// (identity separate from presentation). Before this, buckets keyed on
// `sizeName` collapsed colour/option siblings (Emerald/Ivory "m" merged).
//
// `sizeName`/`colorName`/`optionName` on a row come from the DRI-16 additive
// server payload; every legacy beverage row lacks the variant fields, so both
// its key and label resolve to `sizeName` exactly as before.

/** Bucket key along the size dimension: exact Size id, legacy fallback to the
 *  stored name only for rows that lack an id, then '—' (poReceive.helpers
 *  fallback pattern). Not for display — see `getRowLabel`. */
export function sizeRowKey(r: Pick<StockRow, 'sizeId' | 'sizeName'>): string {
  return r.sizeId || r.sizeName || '—';
}

/** Full identity label for a stock row's size, via the shared
 *  size-variant-label util. Row objects that carry only size identity can also
 *  use this (partial `sizeId` optional). */
export function sizeRowLabel(r: {
  sizeName?: string | null;
  colorName?: string | null;
  optionName?: string | null;
}): string {
  return flatRowSizeLabel(r) || r.sizeName || '—';
}

// ── Dimension key resolution ────────────────────────────────────────────────────

/** Resolves a stock row to its bucket key along any dimension. */
export function getRowKey(
  r: StockRow,
  dim: GroupByKey,
  prodMeta: Record<string, ProdMeta>,
): string {
  const meta = prodMeta[String(r.subProductId)];
  switch (dim) {
    // Identity is the record id; same-named records must never merge.
    case 'warehouse':
      return r.warehouseId ? String(r.warehouseId) : r.warehouseName || 'Unknown Warehouse';
    case 'product':
      return r.subProductId
        ? String(r.subProductId)
        : r.productName || r.sku || 'Unknown Product';
    case 'product_category':
      return meta?.catName || 'Uncategorized';
    case 'subcategory':
      return meta?.subCatName || meta?.catName || 'Uncategorized';
    case 'brand':
      return meta?.brandName || 'No Brand';
    case 'size':
      return sizeRowKey(r);
    case 'stock_status':
      return STOCK_STATUS_LABEL[stockStatus(r)];
    case 'expiry':
      return EXPIRY_LABEL[expiryBucket(r)];
    default:
      return 'Unknown';
  }
}

/**
 * Display label for a row along a dimension. Identity ≠ presentation: the size
 * dimension keys by exact Size ID (`getRowKey`) but presents the shared full
 * identity label; every other dimension's label is its key.
 */
export function getRowLabel(
  r: StockRow,
  dim: GroupByKey,
  prodMeta: Record<string, ProdMeta>,
): string {
  if (dim === 'size') return sizeRowLabel(r);
  if (dim === 'warehouse') return r.warehouseName || 'Unknown Warehouse';
  if (dim === 'product') return r.productName || r.sku || 'Unknown Product';
  return getRowKey(r, dim, prodMeta);
}

/** Extra text that tells two same-named buckets apart (SKU, short id). */
function labelHint(r: StockRow, dim: GroupByKey, key: string): string {
  if (dim === 'product' && r.sku) return r.sku;
  return `#${key.slice(-4)}`;
}

/**
 * Display labels for one dimension's keys. Unique names stay as-is; names
 * shared by different keys get a distinguishing suffix so chart categories,
 * legends and pivot headers never show two identical entries.
 */
export function distinctLabels(
  firstRows: Map<string, StockRow>,
  dim: GroupByKey,
  prodMeta: Record<string, ProdMeta>,
): Record<string, string> {
  const base = new Map<string, string>();
  const counts = new Map<string, number>();
  firstRows.forEach((r, key) => {
    const label = getRowLabel(r, dim, prodMeta);
    base.set(key, label);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  });
  const out: Record<string, string> = {};
  base.forEach((label, key) => {
    out[key] =
      (counts.get(label) ?? 0) > 1 ? `${label} · ${labelHint(firstRows.get(key)!, dim, key)}` : label;
  });
  return out;
}

// ── Natural order for ordinal dimensions ──────────────────────────────────────

const NATURAL_ORDER: Partial<Record<GroupByKey, string[]>> = {
  stock_status: ['in', 'low', 'out'].map((k) => STOCK_STATUS_LABEL[k as StockStatus]),
  expiry: EXPIRY_ORDER.map((k) => EXPIRY_LABEL[k]),
};

/** True for dimensions whose buckets have an inherent order (status, expiry). */
export function isOrdinalDim(dim: GroupByKey): boolean {
  return dim in NATURAL_ORDER;
}

/**
 * Orders bucket keys for display: ordinal dimensions keep their natural
 * sequence (Expired → No Expiry, In → Out); every other dimension is largest
 * value first.
 */
export function orderKeys(keys: string[], dim: GroupByKey, valueOf: (k: string) => number): string[] {
  const natural = NATURAL_ORDER[dim];
  if (natural) return [...keys].sort((a, b) => natural.indexOf(a) - natural.indexOf(b));
  return [...keys].sort((a, b) => valueOf(b) - valueOf(a));
}

// ── Filtering ──────────────────────────────────────────────────────────────────

/** Lower-cased text a stock row is searched by: tenant name, catalogue name, SKU, location. */
export function stockRowSearchText(x: StockRow): string {
  return [x.productName, x.platformName, x.sku, x.warehouseName]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function applyFilters(
  rows: StockRow[],
  filters: string[],
  prodMeta: Record<string, ProdMeta>,
  now = Date.now(),
): StockRow[] {
  let r = [...rows];

  const states = filters.filter((key) => ['in_stock', 'low_stock', 'out_of_stock'].includes(key));
  if (states.length)
    r = r.filter((row) =>
      states.some((key) =>
        key === 'in_stock'
          ? stockStatus(row) === 'in'
          : key === 'low_stock'
            ? stockStatus(row) === 'low'
            : stockStatus(row) === 'out',
      ),
    );
  const productIds = filters
    .filter((key) => key.startsWith('product_') && !key.startsWith('product_search:'))
    .map((key) => key.slice(8));
  if (productIds.length) r = r.filter((row) => productIds.includes(String(row.subProductId)));
  const warehouseIds = filters
    .filter((key) => key.startsWith('warehouse_') && !key.startsWith('warehouse_search:'))
    .map((key) => key.slice(10));
  if (warehouseIds.length) r = r.filter((row) => warehouseIds.includes(String(row.warehouseId)));
  if (filters.includes('has_reserved')) r = r.filter((x) => (x.reservedQuantity || 0) > 0);
  if (filters.includes('expiring_soon'))
    r = r.filter((x) => {
      const b = expiryBucket(x, now);
      return b === 'expired' || b === 'd30' || b === 'd90';
    });

  const productVals = filters
    .filter((f) => f.startsWith('product_search:'))
    .map((f) => f.slice(15).trim().toLowerCase())
    .filter(Boolean);
  if (productVals.length > 0)
    r = r.filter((x) =>
      productVals.some(
        (q) =>
          (x.productName ?? '').toLowerCase().includes(q) ||
          (x.platformName ?? '').toLowerCase().includes(q) ||
          (x.sku ?? '').toLowerCase().includes(q),
      ),
    );

  const warehouseVals = filters
    .filter((f) => f.startsWith('warehouse_search:'))
    .map((f) => f.slice(17).trim().toLowerCase())
    .filter(Boolean);
  if (warehouseVals.length > 0)
    r = r.filter((x) =>
      warehouseVals.some((q) => (x.warehouseName ?? '').toLowerCase().includes(q)),
    );

  const catNameVals = filters
    .filter((f) => f.startsWith('catname_search:'))
    .map((f) => f.slice(15).trim().toLowerCase())
    .filter(Boolean);
  if (catNameVals.length > 0)
    r = r.filter((x) => {
      const meta = prodMeta[String(x.subProductId)];
      const cat = (meta?.catName || '').toLowerCase();
      const sub = (meta?.subCatName || '').toLowerCase();
      return catNameVals.some((q) => cat.includes(q) || sub.includes(q));
    });

  const categoryIds = filters.filter((f) => f.startsWith('category_')).map((f) => f.slice(9));
  if (categoryIds.length > 0)
    r = r.filter((x) => categoryIds.includes(prodMeta[String(x.subProductId)]?.catId || ''));

  const subcatIds = filters.filter((f) => f.startsWith('subcategory_')).map((f) => f.slice(12));
  if (subcatIds.length > 0)
    r = r.filter((x) => subcatIds.includes(prodMeta[String(x.subProductId)]?.subCatId || ''));

  const brandIds = filters.filter((f) => f.startsWith('brand_')).map((f) => f.slice(6));
  if (brandIds.length > 0)
    r = r.filter((x) => brandIds.includes(prodMeta[String(x.subProductId)]?.brandId || ''));

  return r;
}

// ── Measure aggregation ─────────────────────────────────────────────────────────

export function aggregateMeasure(
  rows: StockRow[],
  measure: Measure,
  toBase: (amount: number, currency: string) => number,
): number {
  switch (measure) {
    case 'stock_value':
      return rows.reduce((s, r) => s + toBase(rowStockValue(r), getCurrencyCode()), 0);
    case 'on_hand_qty':
      return rows.reduce((s, r) => s + (r.currentQuantity || 0), 0);
    case 'available_qty':
      return rows.reduce((s, r) => s + availableQty(r), 0);
    case 'reserved_qty':
      return rows.reduce((s, r) => s + (r.reservedQuantity || 0), 0);
    case 'sku_count': {
      const set = new Set<string>();
      rows.forEach((r) => set.add(String(r.subProductId)));
      return set.size;
    }
    case 'line_count':
      return rows.length;
    default:
      return 0;
  }
}

// ── Sorting ────────────────────────────────────────────────────────────────────

export function applySortStack<T extends { label: string; orders: number; isoKey: string }>(
  rows: T[],
  sortStack: SortCriterion[],
  getValue: (row: T) => number,
): T[] {
  const sorted = [...rows];

  if (sortStack.length === 0) {
    sorted.sort((a, b) => getValue(b) - getValue(a));
    return sorted;
  }

  sorted.sort((a, b) => {
    for (const { field, dir } of sortStack) {
      let cmp = 0;
      if (field === 'value') cmp = getValue(a) - getValue(b);
      else if (field === 'lines') cmp = a.orders - b.orders;
      else cmp = a.label.localeCompare(b.label);
      if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
  return sorted;
}

// ── Single-level grouping ────────────────────────────────────────────────────
export function computeGroupData(
  rows: StockRow[],
  groupBy: GroupByKey,
  measure: Measure,
  prodMeta: Record<string, ProdMeta>,
  toBase: (amount: number, currency: string) => number,
  sortStack: SortCriterion[],
): GroupRow[] {
  const groups = new Map<string, StockRow[]>();
  rows.forEach((r) => {
    const key = getRowKey(r, groupBy, prodMeta);
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  });
  const firstRows = new Map(Array.from(groups, ([k, list]) => [k, list[0]]));
  const labels = distinctLabels(firstRows, groupBy, prodMeta);

  const out: GroupRow[] = Array.from(groups, ([key, list]) => ({
    label: labels[key],
    isoKey: key,
    value: aggregateMeasure(list, measure, toBase),
    orders: list.length,
    orderList: list,
  }));

  if (sortStack.length === 0 && isOrdinalDim(groupBy)) {
    const byKey = new Map(out.map((g) => [g.isoKey, g]));
    return orderKeys(Array.from(byKey.keys()), groupBy, (k) => byKey.get(k)!.value).map(
      (k) => byKey.get(k)!,
    );
  }
  return applySortStack(out, sortStack, (r) => r.value);
}

// ── Two-level grouping ───────────────────────────────────────────────────────

export interface MultiSeriesResult {
  rows: GroupRow2[];
  series: string[];
  /** Series-key → display label (size keys are Size IDs; labels are full). */
  seriesLabels: Record<string, string>;
  orderMap: Record<string, Record<string, StockRow[]>>;
}

export function computeMultiSeries(
  rows: StockRow[],
  groupBy: GroupByKey,
  groupBy2: GroupByKey,
  measure: Measure,
  prodMeta: Record<string, ProdMeta>,
  toBase: (amount: number, currency: string) => number,
  sortStack: SortCriterion[],
): MultiSeriesResult {
  const orderMap: Record<string, Record<string, StockRow[]>> = {};
  const g1First = new Map<string, StockRow>();
  const g2First = new Map<string, StockRow>();
  const g2Rows = new Map<string, StockRow[]>();

  rows.forEach((r) => {
    const g1 = getRowKey(r, groupBy, prodMeta);
    const g2 = getRowKey(r, groupBy2, prodMeta);
    if (!g1First.has(g1)) g1First.set(g1, r);
    if (!g2First.has(g2)) g2First.set(g2, r);
    (g2Rows.get(g2) ?? g2Rows.set(g2, []).get(g2)!).push(r);
    ((orderMap[g1] ||= {})[g2] ||= []).push(r);
  });

  const rowLabels = distinctLabels(g1First, groupBy, prodMeta);
  const seriesLabels = distinctLabels(g2First, groupBy2, prodMeta);
  const seriesTotals = new Map(
    Array.from(g2Rows, ([k, list]) => [k, aggregateMeasure(list, measure, toBase)]),
  );
  const series = orderKeys(Array.from(g2Rows.keys()), groupBy2, (k) => seriesTotals.get(k) ?? 0);

  const outRows: GroupRow2[] = Array.from(g1First.keys()).map((g1) => {
    const row: GroupRow2 = {
      label: rowLabels[g1],
      isoKey: g1,
      __total__: 0,
      orders: 0,
      orderList: [],
    };
    series.forEach((s) => {
      const list = orderMap[g1][s] || [];
      row.orderList.push(...list);
      const val = aggregateMeasure(list, measure, toBase);
      row[s] = val;
    });
    // Total over the whole bucket: non-additive measures (SKU count) must not
    // be the sum of their series.
    row.__total__ = aggregateMeasure(row.orderList, measure, toBase);
    row.orders = row.orderList.length;
    return row;
  });

  let sortedRows: GroupRow2[];
  if (sortStack.length === 0 && isOrdinalDim(groupBy)) {
    const byKey = new Map(outRows.map((r) => [r.isoKey, r]));
    sortedRows = orderKeys(Array.from(byKey.keys()), groupBy, () => 0).map((k) => byKey.get(k)!);
  } else {
    sortedRows = applySortStack(outRows, sortStack, (r) => r.__total__);
  }
  return { rows: sortedRows, series, seriesLabels, orderMap };
}

export const OTHERS_SERIES = '__others__';

/**
 * Colour for a chart bucket/series: status and expiry buckets keep their
 * meaning colour (green = in stock, red = out/expired); the folded "others"
 * series is neutral grey; everything else cycles the palette by position.
 */
export function bucketColor(key: string, index: number): string {
  if (key === OTHERS_SERIES || key === '__others__') return '#b8b0a4';
  return STATUS_COLOR[key] ?? EXPIRY_COLOR[key] ?? PALETTE[index % PALETTE.length];
}

/**
 * Caps the number of series a chart draws: the `max - 1` largest series stay,
 * the rest fold into one "N others" series (values, drill rows and labels all
 * merged) so stacked bars and legends stay readable. Tables use the full set.
 */
export function limitSeries(multi: MultiSeriesResult, max: number): MultiSeriesResult {
  if (multi.series.length <= max) return multi;
  const keep = multi.series.slice(0, max - 1);
  const folded = multi.series.slice(max - 1);
  const orderMap: MultiSeriesResult['orderMap'] = {};
  const rows = multi.rows.map((r) => {
    const next: GroupRow2 = { ...r };
    const buckets = multi.orderMap[r.isoKey] ?? {};
    const merged: StockRow[] = [];
    let othersValue = 0;
    folded.forEach((s) => {
      othersValue += (r[s] as number) ?? 0;
      merged.push(...(buckets[s] ?? []));
      delete next[s];
    });
    next[OTHERS_SERIES] = othersValue;
    orderMap[r.isoKey] = { ...buckets, [OTHERS_SERIES]: merged };
    return next;
  });
  return {
    rows,
    series: [...keep, OTHERS_SERIES],
    seriesLabels: { ...multi.seriesLabels, [OTHERS_SERIES]: `${folded.length} others` },
    orderMap,
  };
}

// ── Hierarchical pivot (Odoo-style) ─────────────────────────────────────────────

export interface HierPivotResult {
  rowVals0: string[];
  colVals0: string[];
  /** Pivot-value key → display label ('size' keys are Size IDs; labels full). */
  keyLabels: Record<string, string>;
  /** Level-1 children of each top row/column key (kept for older callers). */
  subRowValsMap: Record<string, string[]>;
  subColValsMap: Record<string, string[]>;
  /** Ordered child keys under a row path, at any depth ([] at the leaves). */
  rowChildren: (path: string[]) => string[];
  /** Ordered child keys under a column path, at any depth. */
  colChildren: (path: string[]) => string[];
  getValue: (rowPath: string[], colPath: string[]) => number;
  getOrderCount: (rowPath: string[], colPath: string[]) => number;
  getOrders: (rowPath: string[], colPath: string[]) => StockRow[];
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
  maxCellVal: number;
}

export function computeHierarchicalPivot(
  rows: StockRow[],
  rowDims: GroupByKey[],
  colDims: GroupByKey[],
  measure: Measure,
  prodMeta: Record<string, ProdMeta>,
  toBase: (amount: number, currency: string) => number,
  /** The chart Sort menu; orders pivot ROWS at every level (columns keep the default). */
  sortStack: SortCriterion[] = [],
): HierPivotResult | null {
  if (rowDims.length === 0) return null;

  // Each cache cell holds the deduped set of rows whose key paths cover it.
  const cache = new Map<string, Map<string, StockRow>>();
  const numCache = new Map<string, number>();
  const pathKey = (path: string[]) => path.join('\x00');
  const cacheKey = (rPath: string[], cPath: string[]) => pathKey(rPath) + '\x01' + pathKey(cPath);

  // Children per path prefix, in first-seen order (ordered below).
  const rowKids = new Map<string, Set<string>>();
  const colKids = new Map<string, Set<string>>();
  // First row per (dimension, key) for labelling.
  const firstByDim = new Map<GroupByKey, Map<string, StockRow>>();

  const note = (dim: GroupByKey, key: string, r: StockRow) => {
    const m = firstByDim.get(dim) ?? firstByDim.set(dim, new Map()).get(dim)!;
    if (!m.has(key)) m.set(key, r);
  };
  const addChildren = (kids: Map<string, Set<string>>, keys: string[]) => {
    for (let i = 0; i < keys.length; i++) {
      const parent = pathKey(keys.slice(0, i));
      (kids.get(parent) ?? kids.set(parent, new Set()).get(parent)!).add(keys[i]);
    }
  };

  rows.forEach((r) => {
    const rKeys = rowDims.map((d) => getRowKey(r, d, prodMeta));
    const cKeys = colDims.map((d) => getRowKey(r, d, prodMeta));
    rKeys.forEach((k, i) => note(rowDims[i], k, r));
    cKeys.forEach((k, i) => note(colDims[i], k, r));
    addChildren(rowKids, rKeys);
    addChildren(colKids, cKeys);
    for (let ri = 0; ri <= rKeys.length; ri++) {
      for (let ci = 0; ci <= cKeys.length; ci++) {
        const k = cacheKey(rKeys.slice(0, ri), cKeys.slice(0, ci));
        (cache.get(k) ?? cache.set(k, new Map()).get(k)!).set(r._id, r);
      }
    }
  });

  const keyLabels: Record<string, string> = {};
  firstByDim.forEach((m, dim) => Object.assign(keyLabels, distinctLabels(m, dim, prodMeta)));

  const getVal = (rowPath: string[], colPath: string[]): number => {
    const k = cacheKey(rowPath, colPath);
    const hit = numCache.get(k);
    if (hit !== undefined) return hit;
    const e = cache.get(k);
    const val = e ? aggregateMeasure(Array.from(e.values()), measure, toBase) : 0;
    numCache.set(k, val);
    return val;
  };

  const ordered = new Map<string, string[]>();
  const childrenOf = (axis: 'r' | 'c', path: string[]): string[] => {
    const dims = axis === 'r' ? rowDims : colDims;
    const dim = dims[path.length];
    if (!dim) return [];
    const memo = `${axis}${pathKey(path)}`;
    const hit = ordered.get(memo);
    if (hit) return hit;
    const kids = Array.from((axis === 'r' ? rowKids : colKids).get(pathKey(path)) ?? []);
    const val = (k: string) =>
      axis === 'r' ? getVal([...path, k], []) : getVal([], [...path, k]);
    const out =
      axis === 'r' && sortStack.length > 0
        ? [...kids].sort((a, b) => {
            for (const { field, dir } of sortStack) {
              const pa = [...path, a];
              const pb = [...path, b];
              const cmp =
                field === 'value'
                  ? getVal(pa, []) - getVal(pb, [])
                  : field === 'lines'
                    ? (cache.get(cacheKey(pa, []))?.size ?? 0) - (cache.get(cacheKey(pb, []))?.size ?? 0)
                    : (keyLabels[a] ?? a).localeCompare(keyLabels[b] ?? b);
              if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
            }
            return 0;
          })
        : orderKeys(kids, dim, val);
    ordered.set(memo, out);
    return out;
  };
  const rowChildren = (path: string[]) => childrenOf('r', path);
  const colChildren = (path: string[]) => childrenOf('c', path);

  const rowVals0 = rowChildren([]);
  const colVals0 = colChildren([]);
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  rowVals0.forEach((k) => (rowTotals[k] = getVal([k], [])));
  colVals0.forEach((k) => (colTotals[k] = getVal([], [k])));

  const subRowValsMap: Record<string, string[]> = {};
  rowVals0.forEach((rk) => (subRowValsMap[rk] = rowChildren([rk])));
  const subColValsMap: Record<string, string[]> = {};
  colVals0.forEach((ck) => (subColValsMap[ck] = colChildren([ck])));

  let maxCellVal = 0;
  rowVals0.forEach((rk) => {
    if (colVals0.length === 0) maxCellVal = Math.max(maxCellVal, rowTotals[rk]);
    colVals0.forEach((ck) => (maxCellVal = Math.max(maxCellVal, getVal([rk], [ck]))));
  });

  return {
    rowVals0,
    colVals0,
    keyLabels,
    subRowValsMap,
    subColValsMap,
    rowChildren,
    colChildren,
    getValue: getVal,
    getOrderCount: (rowPath, colPath) => cache.get(cacheKey(rowPath, colPath))?.size ?? 0,
    getOrders: (rowPath, colPath) =>
      Array.from(cache.get(cacheKey(rowPath, colPath))?.values() ?? []),
    rowTotals,
    colTotals,
    grandTotal: getVal([], []),
    maxCellVal,
  };
}

// ── KPI rollup (extracted from the page for unit-testability) ──────────────────

export interface AnalysisKpis {
  value: number;
  onHand: number;
  available: number;
  skuCount: number;
  lowLines: number;
  outLines: number;
  riskValue: number;
  lowOutPct: number;
}

/**
 * Headline metrics over the filtered set. Costs are NGN-base; `toBase` is kept
 * for parity with purchases analytics and future multi-currency support.
 */
export function computeKpis(
  rows: StockRow[],
  toBase: (amount: number, currency: string) => number,
): AnalysisKpis {
  let value = 0;
  let onHand = 0;
  let available = 0;
  let lowLines = 0;
  let outLines = 0;
  let riskValue = 0;
  const skus = new Set<string>();
  rows.forEach((r) => {
    const lineValue = toBase(rowStockValue(r), getCurrencyCode());
    value += lineValue;
    onHand += r.currentQuantity || 0;
    available += availableQty(r);
    if ((r.currentQuantity || 0) > 0) skus.add(String(r.subProductId));
    const st = stockStatus(r);
    if (st === 'low') lowLines += 1;
    if (st === 'out') outLines += 1;
    const eb = expiryBucket(r);
    if (eb === 'expired' || eb === 'd30' || eb === 'd90')
      riskValue += lineValue;
  });
  const lineTotal = rows.length || 1;
  return {
    value,
    onHand,
    available,
    skuCount: skus.size,
    lowLines,
    outLines,
    riskValue,
    lowOutPct: ((lowLines + outLines) / lineTotal) * 100,
  };
}

// ── CSV export for the grouped table view ─────────────────────────────────────

/** RFC-4180 field escaping (same rules as the detail-page export pipeline). */
export function csvEscapeField(v: string | number): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV for the grouped table's on-screen columns: rank, label, line count,
 * measure value, share % and cumulative %. Values reuse fmtMeasureVal so the
 * export matches what the user sees (₦ formatting included).
 */
export function buildGroupedTableCSV(
  data: GroupRow[],
  groupLabel: string,
  measureLabel: string,
  measure: Measure,
): string {
  let cumulative = 0;
  const total = data.reduce((s, r) => s + r.value, 0) || 1;
  const header = ['#', groupLabel, 'Lines', measureLabel, 'Share %', 'Cumulative %']
    .map(csvEscapeField)
    .join(',');
  const body = data.map((r, i) => {
    cumulative += r.value;
    const share = ((r.value / total) * 100).toFixed(1);
    const cumPct = ((cumulative / total) * 100).toFixed(1);
    return [i + 1, r.label, r.orders, fmtMeasureVal(r.value, measure), share, cumPct]
      .map(csvEscapeField)
      .join(',');
  });
  return [header, ...body].join('\r\n');
}
