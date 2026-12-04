// Tabs on a location's detail page (Shops & Locations). A plain warehouse has
// no tills, so Registers and Sales show only once a POS register draws stock
// from it.
import type { Warehouse } from '@/services/warehouse.service';

export type LocationTabKey = 'overview' | 'stock' | 'registers' | 'staff' | 'transfers' | 'purchases' | 'sales';

const ALL: { key: LocationTabKey; label: string; pos?: true }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'stock', label: 'Stock' },
  { key: 'registers', label: 'Registers', pos: true },
  { key: 'staff', label: 'Staff' },
  { key: 'transfers', label: 'Transfers' },
  { key: 'purchases', label: 'Purchases' },
  { key: 'sales', label: 'Sales', pos: true },
];

export function locationTabs(type: Warehouse['type'], registerCount: number) {
  const pos = type !== 'warehouse' || registerCount > 0;
  return ALL.filter(tab => pos || !tab.pos);
}

/**
 * Tabs once the location and its summary have both loaded; null before then,
 * so a plain warehouse never flashes Registers/Sales and ?tab= is not judged
 * against a guessed type.
 */
export function readyLocationTabs(warehouse: Pick<Warehouse, 'type'> | null | undefined, summaryLoaded: boolean, registerCount: number) {
  if (!warehouse || !summaryLoaded) return null;
  return locationTabs(warehouse.type, registerCount);
}

export function parseLocationTab(value: string | null, tabs: { key: LocationTabKey }[]): LocationTabKey {
  return tabs.find(tab => tab.key === value)?.key ?? 'overview';
}
