const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const Tenant = require('../models/Tenant');
const WarehouseStock = require('../models/WarehouseStock');
const SubProduct = require('../models/SubProduct');
const warehouse = require('../services/warehouse.service');
const { getInventoryValuation } = require('../services/inventory.service');

test('a scoped movement omits legacy balances and the other warehouse', () => {
  const { scopedMovement } = require('../services/warehouseStockReport');
  const row = {
    warehouse: { _id: 'visible' }, sourceWarehouse: { _id: 'visible' },
    destinationWarehouse: { _id: 'hidden', name: 'Restricted Warehouse' },
    quantity: 4, quantityBefore: 100, quantityAfter: 96,
  };
  assert.deepEqual(scopedMovement(row, new Set(['visible'])), {
    warehouse: { _id: 'visible' }, sourceWarehouse: { _id: 'visible' }, quantity: 4,
  });
});

test('warehouse-scoped valuation never falls back to tenant stock totals', async t => {
  const tenantId = new Types.ObjectId();
  const warehouseId = new Types.ObjectId().toString();
  t.mock.method(Tenant, 'findById', () => ({
    select: () => ({ lean: async () => ({ warehouseSettings: {} }) }),
  }));
  const read = t.mock.method(warehouse, 'getAllStock', async (tenant, settings, scope) => {
    assert.equal(String(tenant), String(tenantId));
    assert.deepEqual(settings, {});
    assert.deepEqual(scope, { warehouseIds: [warehouseId] });
    return [{ subProductId: 'assigned', currentQuantity: 2, costPrice: 3, sellingPrice: 5 }];
  });
  t.mock.method(WarehouseStock, 'exists', () => assert.fail('Do not check other tenant warehouses'));
  t.mock.method(SubProduct, 'aggregate', () => assert.fail('Do not read tenant stock totals'));

  assert.deepEqual(await getInventoryValuation(tenantId, { warehouseIds: [] }), {
    totalItems: 0, totalUnits: 0, totalValue: 0, totalRetailValue: 0, potentialProfit: 0,
  });
  assert.equal(read.mock.callCount(), 0);
  assert.deepEqual(await getInventoryValuation(tenantId, { warehouseIds: [warehouseId] }), {
    totalItems: 1, totalUnits: 2, totalValue: 6, totalRetailValue: 10, potentialProfit: 4,
  });
});
