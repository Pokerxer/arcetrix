// The product stock page must show the same carrying value as the Inventory
// pages (getAllStock): batches valued by the tenant method, standard-cost fallback.
const test = require('node:test');
const assert = require('node:assert/strict');

test('stock-by-warehouse rows carry the batch carrying value per warehouse line', async (t) => {
  const Stock = require('../models/WarehouseStock');
  const Batch = require('../models/WarehouseBatch');
  const service = require('../services/warehouse.service');
  const cursor = (rows) => {
    const q = { select: () => q, populate: () => q, sort: () => q, lean: async () => rows };
    return q;
  };
  const rows = [
    { _id: 'a', subProduct: { _id: 'p', costPrice: 100 }, size: { _id: 's', costPrice: 0 },
      warehouse: { _id: 'w1', name: 'Main' }, currentQuantity: 5, reservedQuantity: 0 },
    { _id: 'b', subProduct: { _id: 'p', costPrice: 100 }, size: { _id: 's', costPrice: 0 },
      warehouse: { _id: 'w2', name: 'Depot' }, currentQuantity: 2, reservedQuantity: 0 },
  ];
  t.mock.method(Stock, 'find', () => cursor(rows));
  let batchQuery;
  t.mock.method(Batch, 'find', (q) => {
    batchQuery = q;
    return cursor([
      { warehouse: 'w1', size: 's', quantity: 3, unitCost: 300, receivedDate: '2026-01-01' },
      { warehouse: 'w1', size: 's', quantity: 10, unitCost: 500, receivedDate: '2026-02-01' },
    ]);
  });
  const [main, depot] = await service.getStockByWarehouse('p', 't', { valuationMethod: 'fifo' });
  assert.equal(batchQuery.tenant, 't');
  assert.equal(batchQuery.subProduct, 'p');
  assert.equal(main.stockValue, 3 * 300 + 2 * 500); // FIFO over this warehouse's lots
  assert.equal(main.valuationSource, 'batches');
  assert.equal(depot.stockValue, 2 * 100); // no lots → standard cost
  assert.equal(depot.valuationSource, 'standard');
});
