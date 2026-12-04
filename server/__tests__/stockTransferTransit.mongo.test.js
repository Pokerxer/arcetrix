// Dispatch must take the sent units out of what the source can sell
// (held as reserved "in transit"), receipt converts the hold into the move,
// and cancel / short-close hand the undelivered units back to the source.
// Transfers dispatched before this change (no hold) keep their old behaviour.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const jwt = require('jsonwebtoken');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');
const { startRouter } = require('./helpers/routeAuthHarness');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const StockTransfer = require('../models/StockTransfer');

async function setup(t, suffix, { stock = 100, reserved = 0 } = {}) {
  await connectVenueMongo(t, suffix);
  const id = () => new Types.ObjectId();
  const tenant = id(); const owner = id(); const source = id(); const destination = id();
  const item = { subProductId: id(), sizeId: id(), quantity: 40, subProductName: 'Hennessy VS', costPrice: 10 };
  await Tenant.collection.insertOne({ _id: tenant, status: 'approved', isActive: true, plan: 'venue', subscriptionStatus: 'active' });
  await User.collection.insertOne({ _id: owner, tenant, status: 'active', role: 'tenant_owner' });
  await Warehouse.create([
    { _id: source, tenant, name: 'Central', code: 'CEN' },
    { _id: destination, tenant, name: 'Wuse', code: 'WUSE', type: 'store' },
  ]);
  await WarehouseStock.create({ tenant, warehouse: source, subProduct: item.subProductId, size: item.sizeId, currentQuantity: stock, reservedQuantity: reserved });
  const transfer = await StockTransfer.create({
    tenant, sourceWarehouse: source, destinationWarehouse: destination,
    transferNumber: 'TRF-T1', status: 'confirmed', items: [item],
  });
  const app = await startRouter(require('../routes/stockTransfer.routes'), '/api/stock-transfers');
  t.after(() => app.close());
  const token = jwt.sign({ userId: String(owner), role: 'tenant_owner', tenant: String(tenant) }, process.env.JWT_SECRET);
  const req = (suffix2, method = 'POST', body) => fetch(app.url(`/api/stock-transfers/${transfer._id}${suffix2}`), {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const sourceRow = () => WarehouseStock.findOne({ tenant, warehouse: source }).lean();
  const destRow = () => WarehouseStock.findOne({ tenant, warehouse: destination }).lean();
  return { req, sourceRow, destRow, transfer, tenant };
}

test('dispatch holds the sent units at the source and a second dispatch is refused', { skip: !uri }, async t => {
  const { req, sourceRow, transfer } = await setup(t, 'transit_hold');
  const sent = await req('/send');
  assert.equal(sent.status, 200, await sent.clone().text());
  const row = await sourceRow();
  assert.equal(row.currentQuantity, 100);
  assert.equal(row.reservedQuantity, 40, 'dispatched units are no longer sellable at the source');
  const saved = await StockTransfer.findById(transfer._id).lean();
  assert.equal(saved.items[0].heldQty, 40);
  assert.ok(saved.stockHeldAt);
  assert.notEqual((await req('/send')).status, 200);
  assert.equal((await sourceRow()).reservedQuantity, 40, 'no double hold');
});

test('dispatch is refused when reserved stock leaves too little available', { skip: !uri }, async t => {
  const { req, sourceRow } = await setup(t, 'transit_short', { stock: 50, reserved: 15 });
  const sent = await req('/send');
  assert.equal(sent.status, 400);
  assert.equal((await sourceRow()).reservedQuantity, 15, 'existing holds untouched');
});

test('partial receipt consumes the hold; short-close releases the rest', { skip: !uri }, async t => {
  const { req, sourceRow, destRow } = await setup(t, 'transit_receive');
  assert.equal((await req('/send')).status, 200);
  const got = await req('/receive', 'POST', { lines: [{ itemIndex: 0, quantity: 25 }], requestId: 'r1' });
  assert.equal(got.status, 200, await got.clone().text());
  let row = await sourceRow();
  assert.equal(row.currentQuantity, 75);
  assert.equal(row.reservedQuantity, 15);
  assert.equal((await destRow()).currentQuantity, 25);
  const closed = await req('/close');
  assert.equal(closed.status, 200, await closed.clone().text());
  row = await sourceRow();
  assert.equal(row.currentQuantity, 75);
  assert.equal(row.reservedQuantity, 0, 'undelivered units are sellable at the source again');
  // close fires its tax capture without awaiting it; let that write land
  // before teardown drops the database.
  const records = require('mongoose').connection.collection('taxrecords');
  for (let i = 0; i < 40 && !(await records.countDocuments()); i += 1) await new Promise(r => setTimeout(r, 50));
});

test('cancelling a dispatched transfer releases its hold', { skip: !uri }, async t => {
  const { req, sourceRow } = await setup(t, 'transit_cancel');
  assert.equal((await req('/send')).status, 200);
  const cancelled = await req('/status', 'PATCH', { status: 'cancelled' });
  assert.equal(cancelled.status, 200, await cancelled.clone().text());
  const row = await sourceRow();
  assert.equal(row.currentQuantity, 100);
  assert.equal(row.reservedQuantity, 0);
});

test('a transfer dispatched before holds existed still receives the old way', { skip: !uri }, async t => {
  const { req, sourceRow, destRow, transfer } = await setup(t, 'transit_legacy');
  await StockTransfer.updateOne({ _id: transfer._id }, { $set: { status: 'in_transit' } });
  const got = await req('/receive', 'POST', { lines: [{ itemIndex: 0, quantity: 40 }], requestId: 'legacy' });
  assert.equal(got.status, 200, await got.clone().text());
  const row = await sourceRow();
  assert.equal(row.currentQuantity, 60);
  assert.equal(row.reservedQuantity, 0);
  assert.equal((await destRow()).currentQuantity, 40);
});
