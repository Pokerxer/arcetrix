// app/shared/warehouses/product-stock-helpers.ts
//
// Pure maths for one product's stock across warehouses
// (/warehouses/product/[id] and the sub-product Locations tab). Same rules as
// the stock analysis (docs/memory/warehouse-stock-analysis-representation.md):
// value = server carrying value, groups keyed by warehouse id, available
// floored per line.
import type { WarehouseStockRow } from '@/services/warehouseStock.service';
import {
  refIdOf,
  sizeLabelOf,
  warehouseCodeOf,
  warehouseNameOf,
} from './warehouse-ref-helpers';

const obj = <T>(v: T | string | null | undefined): T | null =>
  v && typeof v === 'object' ? v : null;

/** Standard unit cost: size cost wins over sub-product cost; null when unset. */
export function standardCost(r: WarehouseStockRow): number | null {
  const sz = obj(r.size);
  const sp = obj(r.subProduct);
  if (sz?.costPrice && sz.costPrice > 0) return sz.costPrice;
  if (sp?.costPrice && sp.costPrice > 0) return sp.costPrice;
  return null;
}

/** Unit cost shown on a line: the carrying unit cost when the server sent it. */
export function lineUnitCost(r: WarehouseStockRow): number | null {
  if (
    typeof r.valuationUnitCost === 'number' &&
    Number.isFinite(r.valuationUnitCost) &&
    r.valuationUnitCost > 0
  )
    return r.valuationUnitCost;
  return standardCost(r);
}

/**
 * Carrying value of a line (the figure Inventory and stock analysis show);
 * standard cost × on hand only for payloads without it; null = no cost basis.
 */
export function lineValue(r: WarehouseStockRow): number | null {
  if (typeof r.stockValue === 'number' && Number.isFinite(r.stockValue))
    return r.stockValue;
  const c = standardCost(r);
  return c === null ? null : c * (r.currentQuantity || 0);
}

export const lineAvailable = (r: WarehouseStockRow) =>
  Math.max(0, (r.currentQuantity || 0) - (r.reservedQuantity || 0));

export interface ProductStockGroup {
  warehouseId: string;
  name: string;
  code: string;
  rows: WarehouseStockRow[];
  onHand: number;
  reserved: number;
  available: number;
  /** null when no line in the group has a cost basis. */
  value: number | null;
}

export function groupProductStock(
  rows: WarehouseStockRow[],
  filterText: string
) {
  const q = filterText.trim().toLowerCase();
  const visible = q
    ? rows.filter((r) =>
        `${warehouseNameOf(r)} ${warehouseCodeOf(r)} ${sizeLabelOf(r)}`
          .toLowerCase()
          .includes(q)
      )
    : rows;
  const map = new Map<string, ProductStockGroup>();
  for (const r of visible) {
    const id = String(refIdOf(r.warehouse));
    let g = map.get(id);
    if (!g) {
      g = {
        warehouseId: id,
        name: warehouseNameOf(r) || 'Unknown warehouse',
        code: warehouseCodeOf(r),
        rows: [],
        onHand: 0,
        reserved: 0,
        available: 0,
        value: null,
      };
      map.set(id, g);
    }
    g.rows.push(r);
    g.onHand += r.currentQuantity || 0;
    g.reserved += r.reservedQuantity || 0;
    g.available += lineAvailable(r);
    const v = lineValue(r);
    if (v !== null) g.value = (g.value ?? 0) + v;
  }
  const sum = (list: WarehouseStockRow[]) =>
    list.reduce((s, r) => s + (r.currentQuantity || 0), 0);
  return {
    groups: Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    visibleUnits: sum(visible),
    totalUnits: sum(rows),
  };
}

export function productStockKpis(rows: WarehouseStockRow[]) {
  let onHand = 0;
  let reserved = 0;
  let available = 0;
  let value: number | null = null;
  const stocked = new Set<string>();
  for (const r of rows) {
    onHand += r.currentQuantity || 0;
    reserved += r.reservedQuantity || 0;
    available += lineAvailable(r);
    if ((r.currentQuantity || 0) > 0) stocked.add(String(refIdOf(r.warehouse)));
    const v = lineValue(r);
    if (v !== null) value = (value ?? 0) + v;
  }
  return { stockedLocations: stocked.size, onHand, reserved, available, value };
}
