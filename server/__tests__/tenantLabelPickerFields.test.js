'use strict';
// Admin pickers snapshot the tenant's own name on NEW lines (2026-12-14), so the
// tenant-scoped responses they read must carry tenantLabel + tenantLabelProduct.
// A narrower .select() drops them silently — pin the warehouse stock endpoint
// (stock transfer create + warehouse product page read it).
const test = require('node:test');
const assert = require('node:assert/strict');
const WarehouseStock = require('../models/WarehouseStock');
const WarehouseBatch = require('../models/WarehouseBatch');
const InventoryMovement = require('../models/InventoryMovement');
const PurchaseOrder = require('../models/PurchaseOrder');
const warehouseService = require('../services/warehouse.service');

function chain(rows, populates) {
  const q = {};
  for (const m of ['select', 'sort', 'limit']) q[m] = () => q;
  q.populate = (arg) => { populates.push(arg); return q; };
  q.lean = async () => rows;
  return q;
}

test('warehouse stock rows carry the listing tenant label fields', async (t) => {
  const populates = [];
  const sp = { _id: 'sp1', sku: 'S1', product: { _id: 'p1', name: 'Hennessy VSOP' }, tenantLabel: 'Henkessy', tenantLabelProduct: 'p1' };
  t.mock.method(WarehouseStock, 'find', () => chain([{ _id: 'r1', subProduct: sp, size: { _id: 'z1' }, quantity: 3 }], populates));
  t.mock.method(WarehouseBatch, 'find', () => chain([], []));
  t.mock.method(InventoryMovement, 'aggregate', async () => []);
  t.mock.method(PurchaseOrder, 'find', () => chain([], []));
  const rows = await warehouseService.getWarehouseStock('w1', 't1');
  const spPopulate = populates.find((p) => p?.path === 'subProduct');
  for (const field of ['tenantLabel', 'tenantLabelProduct', 'product']) {
    assert.match(spPopulate.select, new RegExp(`\\b${field}\\b`), `subProduct populate selects ${field}`);
  }
  assert.equal(rows[0].subProduct.tenantLabel, 'Henkessy');
});
