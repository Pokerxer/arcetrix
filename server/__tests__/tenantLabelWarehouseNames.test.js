'use strict';
// Warehouse and shop pages show the tenant's own listing name (2026-12-15,
// spec RESUME-2026-11-17-subproduct-tenant-label "Shops and warehouses").
// Tenant-scoped read paths only; a stale label (relinked listing) is ignored.
const test = require('node:test');
const assert = require('node:assert/strict');
const WarehouseStock = require('../models/WarehouseStock');
const WarehouseBatch = require('../models/WarehouseBatch');
const InventoryMovement = require('../models/InventoryMovement');
const PurchaseOrder = require('../models/PurchaseOrder');
const warehouseService = require('../services/warehouse.service');
const { getWarehouseHistory } = require('../services/warehouseHistory.service');
const { getWarehouseHistoryProducts } = require('../services/warehouseHistory.products');
const { withWarehouseProfitTaxonomy } = require('../services/warehouseProfitTaxonomy');

const P = '650000000000000000000009', OLD = '650000000000000000000008';
const SP = '65000000000000000000a001', SZ = '65000000000000000000c001', WH = '65000000000000000000d001';
const listing = (extra = {}) => ({
  _id: SP, sku: 'HEN-1', product: { _id: P, name: 'Hennessy VSOP', images: [] },
  tenantLabel: 'Henkessy', tenantLabelProduct: P, ...extra,
});

function chain(rows, populates = []) {
  const q = {};
  for (const m of ['select', 'sort', 'limit', 'skip']) q[m] = () => q;
  q.populate = (arg) => { populates.push(arg); return q; };
  q.lean = async () => rows;
  return q;
}
const selects = (populates) => populates.find((p) => p?.path === 'subProduct')?.select || '';

function stubStock(t, rows, populates) {
  t.mock.method(WarehouseStock, 'find', () => chain(rows, populates));
  t.mock.method(WarehouseBatch, 'find', () => chain([]));
  t.mock.method(InventoryMovement, 'aggregate', async () => []);
  t.mock.method(PurchaseOrder, 'find', () => chain([]));
}

test('warehouse/shop stock list: product.name is the tenant label, platformName kept', async (t) => {
  const populates = [];
  stubStock(t, [{ _id: 'r1', subProduct: listing(), size: { _id: SZ }, quantity: 3 }], populates);
  const [row] = await warehouseService.getWarehouseStock(WH, 't1');
  assert.equal(row.subProduct.product.name, 'Henkessy');
  assert.equal(row.subProduct.product.platformName, 'Hennessy VSOP');
});

test('warehouse/shop stock list: a stale label keeps the platform name', async (t) => {
  stubStock(t, [{ _id: 'r1', subProduct: listing({ tenantLabelProduct: OLD }), size: { _id: SZ }, quantity: 3 }]);
  const [row] = await warehouseService.getWarehouseStock(WH, 't1');
  assert.equal(row.subProduct.product.name, 'Hennessy VSOP');
});

test('all-locations stock (inventory + analysis): productName is the tenant label', async (t) => {
  const populates = [];
  stubStock(t, [{ _id: 'r1', subProduct: listing(), size: { _id: SZ }, warehouse: { _id: WH, name: 'Shop 1' }, quantity: 3 }], populates);
  const rows = await warehouseService.getAllStock('t1');
  assert.match(selects(populates), /\btenantLabel\b/);
  assert.match(selects(populates), /\btenantLabelProduct\b/);
  assert.equal(rows[0].productName, 'Henkessy');
  // 2026-12-19: the catalogue name rides along so searches still find it.
  assert.equal(rows[0].platformName, 'Hennessy VSOP');
});

test('all-locations stock: no label → no platformName key (row shape unchanged)', async (t) => {
  stubStock(t, [{ _id: 'r1', subProduct: listing({ tenantLabel: '' }), size: { _id: SZ }, warehouse: { _id: WH, name: 'Shop 1' }, quantity: 3 }]);
  const rows = await warehouseService.getAllStock('t1');
  assert.equal(rows[0].productName, 'Hennessy VSOP');
  assert.equal('platformName' in rows[0], false);
});

test('stock by warehouse (product page): product.name is the tenant label', async (t) => {
  const populates = [];
  stubStock(t, [{ _id: 'r1', subProduct: listing(), size: { _id: SZ }, warehouse: { _id: WH, name: 'Shop 1' }, quantity: 3 }], populates);
  const [row] = await warehouseService.getStockByWarehouse(SP, 't1');
  assert.match(selects(populates), /\btenantLabel\b/);
  assert.equal(row.subProduct.product.name, 'Henkessy');
});

test('location history product filter lists the tenant label', async () => {
  const distinct = async () => [SP];
  let selected = '';
  const result = await getWarehouseHistoryProducts('t', WH, {
    Warehouse: { findOne: () => ({ select: () => ({ lean: async () => ({ _id: WH }) }) }) },
    WarehouseStock: { distinct }, WarehouseMovement: { distinct },
    StockTransfer: { distinct }, PurchaseOrder: { distinct },
    SubProduct: {
      find: () => ({
        select: (s) => { selected = s; return { populate: () => ({ lean: async () => [listing()] }) }; },
      }),
    },
  });
  assert.match(selected, /\btenantLabel\b/);
  assert.deepEqual(result, [{ id: SP, label: 'Henkessy · HEN-1', platformName: 'Hennessy VSOP' }]);
});

test('location history movements describe the line with the tenant label', async () => {
  const populates = [];
  const movement = { _id: 'm1', type: 'received', quantity: 2, subProduct: listing(), size: { size: '70cl' }, performedBy: { name: 'Ada' } };
  const result = await getWarehouseHistory('t', WH, { kind: 'movements' }, {
    Warehouse: { findOne: () => ({ select: () => ({ lean: async () => ({ name: 'Shop 1' }) }) }) },
    WarehouseMovement: { find: () => chain([movement], populates), countDocuments: async () => 1 },
  });
  assert.match(selects(populates), /\btenantLabel\b/);
  assert.equal(result.rows[0].description, 'Henkessy · 70cl');
});

test('location profit analysis rows carry the tenant label', async () => {
  let selected = '';
  const rows = await withWarehouseProfitTaxonomy(
    [{ subproductId: SP, productId: P, product: 'Hennessy VSOP' }, { subproductId: null, product: 'Walk-in item' }],
    't',
    {
      SubProduct: { find: () => ({ select: (s) => { selected = s; return { lean: async () => [{ ...listing(), product: P }] }; } }) },
      Product: { find: () => ({ select: () => ({ populate: () => ({ lean: async () => [] }) }) }) },
    },
  );
  assert.match(selected, /\btenantLabel\b/);
  assert.equal(rows[0].product, 'Henkessy');
  assert.equal(rows[1].product, 'Walk-in item');
});

test('staff quantity-only stock report keeps the tenant name and its platformName fallback (2026-12-19)', () => {
  const { quantityReport, quantityReportCsv } = require('../services/warehouseStockReport');
  const [row] = quantityReport([{ _id: 'r', productName: 'Henkessy', platformName: 'Hennessy VSOP', sku: 'HEN-1', costPrice: 9 }]);
  assert.equal(row.productName, 'Henkessy');
  assert.equal(row.platformName, 'Hennessy VSOP');
  assert.equal('costPrice' in row, false);
  const [plain] = quantityReport([{ _id: 'r', productName: 'Jameson' }]);
  assert.equal('platformName' in plain, false);
  assert.doesNotMatch(quantityReportCsv([row]), /Hennessy VSOP/);
});
