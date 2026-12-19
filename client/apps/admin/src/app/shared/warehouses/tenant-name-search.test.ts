// Warehouses show AND search by the tenant's own listing name (2026-12-19,
// RESUME-2026-11-17-subproduct-tenant-label "Warehouses search by the tenant
// name"). User: "The tenant should be able to search based on his tenant's name
// in the warehouses." The catalogue (platform) name still matches as a fallback.
import { expect, test } from 'vitest';
import type { StockRow, WarehouseStockRow } from '@/services/warehouseStock.service';
import { productNameOf, platformNameOf } from './warehouse-ref-helpers';
import { matchesTerm } from './warehouse-detail/stock-filters';
import { applyFilters, stockRowSearchText } from './warehouse-analysis-helpers';
import { analysisFilterOptions } from './warehouse-analysis/filter-options';
import { matchProductOptions } from './warehouse-location-analysis/product-filter';

const line = (sp: Record<string, unknown>): WarehouseStockRow =>
  ({ _id: 'r', warehouse: 'w', subProduct: { _id: 'sp', sku: 'HEN-1', ...sp }, size: { _id: 'sz', size: '70cl' }, currentQuantity: 1, reservedQuantity: 0 }) as unknown as WarehouseStockRow;

test('warehouse stock line name: tenant label wins, stale label ignored', () => {
  expect(productNameOf(line({ product: { _id: 'p', name: 'Hennessy VSOP' }, tenantLabel: 'Henny', tenantLabelProduct: 'p' }))).toBe('Henny');
  expect(productNameOf(line({ product: { _id: 'p', name: 'Hennessy VSOP' }, tenantLabel: 'Henny', tenantLabelProduct: 'old' }))).toBe('Hennessy VSOP');
});

test('warehouse detail search chips match the tenant name and the catalogue name', () => {
  // Server shape: product.name already the label, platformName the catalogue name.
  const r = line({ product: { _id: 'p', name: 'Henny', platformName: 'Hennessy VSOP' }, tenantLabel: 'Henny', tenantLabelProduct: 'p' });
  expect(platformNameOf(r)).toBe('Hennessy VSOP');
  expect(matchesTerm(r, 'henny')).toBe(true);
  expect(matchesTerm(r, 'hennessy vsop')).toBe(true);
  expect(matchesTerm(r, 'jameson')).toBe(false);
});

const stockRow = (over: Partial<StockRow> = {}): StockRow =>
  ({ _id: 'r', warehouseId: 'w', warehouseName: 'Shop 1', subProductId: 'sp', productName: 'Henny', platformName: 'Hennessy VSOP', sku: 'HEN-1', ...over }) as StockRow;

test('stock analysis product search + drill drawer search match both names', () => {
  expect(applyFilters([stockRow()], ['product_search:henny'], {})).toHaveLength(1);
  expect(applyFilters([stockRow()], ['product_search:hennessy'], {})).toHaveLength(1);
  expect(applyFilters([stockRow()], ['product_search:jameson'], {})).toHaveLength(0);
  expect(stockRowSearchText(stockRow())).toContain('hennessy vsop');
  expect(stockRowSearchText(stockRow())).toContain('henny');
});

test('product pickers (analysis + location history) show the tenant name and find the catalogue name', () => {
  const { products } = analysisFilterOptions([stockRow()], {});
  expect(products[0]).toMatchObject({ name: 'Henny · HEN-1', platformName: 'Hennessy VSOP' });
  const options = [{ id: 'sp', label: 'Henny · HEN-1', platformName: 'Hennessy VSOP' }, { id: 'j', label: 'Jameson · J-1' }];
  expect(matchProductOptions(options, 'henny').map((o) => o.id)).toEqual(['sp']);
  expect(matchProductOptions(options, 'hennessy').map((o) => o.id)).toEqual(['sp']);
  expect(matchProductOptions(options, 'jameson, hennessy').map((o) => o.id)).toEqual(['sp', 'j']);
  expect(matchProductOptions(options, '')).toHaveLength(2);
});
