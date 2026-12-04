// Phase 4 of the multi-shop plan: the location page's Transfers and Purchases
// tabs reuse the existing list endpoints with ?warehouse=<id>.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');
const StockTransfer = require('../models/StockTransfer');
const PurchaseOrder = require('../models/PurchaseOrder');
const { getStockTransfers } = require('../controllers/stockTransfer.controller');
const { getPurchaseOrders } = require('../controllers/purchaseOrder.controller');

function call(handler, req) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, set() { return this; }, setHeader() {},
      status(code) { this.statusCode = code; return this; },
      json(body) { resolve({ status: this.statusCode, body }); },
    };
    handler(req, res, reject);
  });
}

test('?warehouse= narrows transfers (either side) and purchase orders to one location', { skip: !uri }, async t => {
  await connectVenueMongo(t, 'location_list_filters');
  const id = () => new Types.ObjectId();
  const tenant = id(); const wuse = id(); const maitama = id(); const depot = id();
  const transfer = (n, sourceWarehouse, destinationWarehouse) => ({
    tenant, transferNumber: n, sourceWarehouse, destinationWarehouse, status: 'draft', items: [], createdAt: new Date(),
  });
  await StockTransfer.collection.insertMany([
    transfer('T-OUT', wuse, maitama), transfer('T-IN', depot, wuse), transfer('T-OTHER', depot, maitama),
  ]);
  await PurchaseOrder.collection.insertMany([
    { tenant, poNumber: 'PO-W', warehouse: wuse, status: 'draft', items: [], createdAt: new Date() },
    { tenant, poNumber: 'PO-D', warehouse: depot, status: 'draft', items: [], createdAt: new Date() },
  ]);
  const req = query => ({ tenant: { _id: tenant }, user: { _id: id(), role: 'tenant_owner', tenant }, query });

  const transfers = await call(getStockTransfers, req({ warehouse: String(wuse) }));
  assert.deepEqual(transfers.body.data.map(row => row.transferNumber).sort(), ['T-IN', 'T-OUT']);
  const all = await call(getStockTransfers, req({}));
  assert.equal(all.body.data.length, 3, 'no filter → unchanged');

  const orders = await call(getPurchaseOrders, req({ warehouse: String(wuse) }));
  assert.deepEqual(orders.body.data.map(row => row.poNumber), ['PO-W']);

  const bad = await call(getStockTransfers, req({ warehouse: 'nope' })).catch(error => error);
  assert.equal(bad.statusCode ?? bad.status, 400);
});
