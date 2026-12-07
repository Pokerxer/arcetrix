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
const WarehouseBatch = require('../models/WarehouseBatch');
const WarehouseMovement = require('../models/WarehouseMovement');
const InventoryMovement = require('../models/InventoryMovement');
const StockTransfer = require('../models/StockTransfer');
const { replaceWarehouseGrant } = require('../services/warehouseAccess');

test('transfer receipt rolls back the first line if a later line fails and makes retries idempotent', { skip: !uri }, async t => {
  await connectVenueMongo(t, 'transfer_receipt_access');
  const { postTransferReceipt } = require('../services/postTransferReceipt');
  const id = () => new Types.ObjectId();
  const tenantId = id();
  const userId = id();
  const sourceWarehouse = id();
  const destinationWarehouse = id();
  const first = { subProductId: id(), sizeId: id(), quantity: 4, subProductName: 'First', costPrice: 10, taxRate: 7.5 };
  const second = { subProductId: id(), sizeId: id(), quantity: 2, subProductName: 'Second', costPrice: 10 };
  await Warehouse.create([
    { _id: sourceWarehouse, tenant: tenantId, name: 'Source', code: 'SOURCE' },
    { _id: destinationWarehouse, tenant: tenantId, name: 'Destination', code: 'DEST' },
  ]);
  const sourceStock = await WarehouseStock.create({
    tenant: tenantId, warehouse: sourceWarehouse,
    subProduct: first.subProductId, size: first.sizeId, currentQuantity: 4,
  });
  await WarehouseBatch.create({
    tenant: tenantId, warehouse: sourceWarehouse, subProduct: first.subProductId,
    size: first.sizeId, batchNumber: 'LOT-1', quantity: 4, unitCost: 8,
  });
  const transfer = await StockTransfer.create({
    tenant: tenantId, sourceWarehouse, destinationWarehouse, internalSale: true,
    transferNumber: 'TRF-1', status: 'in_transit', createdBy: userId, items: [first, second],
  });
  const context = {
    id: transfer._id, tenantId, userId,
    authorize: async doc => assert.equal(String(doc.destinationWarehouse), String(destinationWarehouse)),
  };
  await assert.rejects(postTransferReceipt({
    ...context, lines: [{ itemIndex: 0, quantity: 4 }, { itemIndex: 1, quantity: 2 }],
  }), /Insufficient stock/);
  assert.equal((await WarehouseStock.findById(sourceStock._id)).currentQuantity, 4);
  assert.equal(await WarehouseMovement.countDocuments({ tenant: tenantId }), 0);
  assert.equal(await InventoryMovement.countDocuments({ tenant: tenantId }), 0);
  assert.equal((await StockTransfer.findById(transfer._id)).receipts.length, 0);

  const receipt = { ...context, requestId: 'receipt-retry', lines: [{ itemIndex: 0, quantity: 4 }] };
  const [firstResult, secondResult] = await Promise.all([postTransferReceipt(receipt), postTransferReceipt(receipt)]);
  assert.equal([firstResult, secondResult].filter(result => result.posted).length, 1);
  assert.equal((await StockTransfer.findById(transfer._id)).receipts.length, 1);
  assert.equal((await StockTransfer.findById(transfer._id)).profitReceipts, undefined);
  const posted = await StockTransfer.findById(transfer._id).select('+profitReceipts');
  assert.equal(posted.receipts[0].lines[0].taxMinor, 300);
  assert.equal(posted.profitReceipts.length, 1);
  assert.equal(posted.profitReceipts[0].lines[0].layers[0].unitCost, 8);
  const { getWarehouseProfitAnalysis } = require('../services/warehouseProfitAnalysis');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(posted.receipts[0].receivedAt);
  const filters = { start: day, end: day, channel: 'transfer' };
  const report = await getWarehouseProfitAnalysis(String(tenantId), String(sourceWarehouse), filters);
  assert.equal(report.transfers.profit, 800);
  assert.equal(report.transfers.tax, 300);
  assert.equal(report.total.quantity, 4);
  const inbound = await getWarehouseProfitAnalysis(String(tenantId), String(destinationWarehouse), filters);
  assert.equal(inbound.count, 0);
  assert.equal(await InventoryMovement.countDocuments({ tenant: tenantId }), 2);
  assert.equal((await WarehouseStock.findById(sourceStock._id)).currentQuantity, 0);
  assert.equal((await WarehouseStock.findOne({ tenant: tenantId, warehouse: destinationWarehouse })).currentQuantity, 4);
});

test('a receipt saves transfer profit for unbatched stock using the source purchase ledger', { skip: !uri }, async t => {
  await connectVenueMongo(t, 'transfer_receipt_profit');
  const { postTransferReceipt } = require('../services/postTransferReceipt');
  const { getWarehouseProfitAnalysis } = require('../services/warehouseProfitAnalysis');
  const id = () => new Types.ObjectId();
  const tenant = id(), sourceWarehouse = id(), destinationWarehouse = id(), userId = id();
  const subProduct = id(), size = id(), purchaseOrder = id();
  await Warehouse.create([
    { _id: sourceWarehouse, tenant, name: 'Source', code: 'SOURCE' },
    { _id: destinationWarehouse, tenant, name: 'Destination', code: 'DEST' },
  ]);
  await WarehouseStock.create({ tenant, warehouse: sourceWarehouse, subProduct, size, currentQuantity: 1 });
  await require('../models/PurchaseOrder').collection.insertOne({ _id: purchaseOrder, tenant, currency: 'NGN' });
  const movement = await InventoryMovement.create({
    tenant, warehouse: sourceWarehouse, subProduct, size, relatedPurchaseOrder: purchaseOrder,
    referenceType: 'purchase_order', type: 'received', category: 'in', quantity: 1,
    quantityBefore: 0, quantityAfter: 1, unitCost: 100000, performedBy: userId,
  });
  const transfer = await StockTransfer.create({
    tenant, sourceWarehouse, destinationWarehouse, internalSale: true,
    transferNumber: 'TRF-PROFIT', status: 'in_transit', createdBy: userId,
    items: [{ subProductId: subProduct, sizeId: size, subProductName: 'Wine', quantity: 1, costPrice: 115000, taxRate: 7.5 }],
  });
  const { transfer: posted } = await postTransferReceipt({
    id: transfer._id, tenantId: tenant, userId, authorize: async () => {},
    lines: [{ itemIndex: 0, quantity: 1 }], requestId: 'receive-profit',
  });
  assert.equal(posted.profitReceipts[0].lines[0].layers[0].unitCost, 100000);
  assert.equal(posted.profitReceipts[0].lines[0].layers[0].estimated, true);
  await InventoryMovement.updateOne({ _id: movement._id, tenant }, { $set: { unitCost: 120000 } });
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(posted.receipts[0].receivedAt);
  const filters = { start: day, end: day, channel: 'transfer' };
  const report = await getWarehouseProfitAnalysis(tenant, sourceWarehouse, filters);
  assert.equal(report.transfers.profit, 1500000);
  assert.equal(report.transfers.tax, 862500);
  assert.equal(report.rows[0].costEstimated, true);
  assert.equal((await getWarehouseProfitAnalysis(tenant, destinationWarehouse, filters)).count, 0);
});

test('staff see authorized transfers and dispatch and receive from their assigned side', { skip: !uri }, async t => {
  await connectVenueMongo(t, 'staff_transfer_access');
  const id = () => new Types.ObjectId();
  const tenant = id();
  const staff = id();
  const source = id();
  const destination = id();
  const other = id();
  const item = { subProductId: id(), sizeId: id(), quantity: 2, subProductName: 'Wine', costPrice: 10 };
  await Tenant.collection.insertOne({ _id: tenant, status: 'approved', isActive: true, plan: 'venue', subscriptionStatus: 'active' });
  await User.collection.insertOne({ _id: staff, tenant, status: 'active', role: 'tenant_staff' });
  await Warehouse.create([
    { _id: source, tenant, name: 'Source', code: 'SRC', managers: [staff], contact: { email: 'supervisor@example.test' } },
    { _id: destination, tenant, name: 'Destination', code: 'DEST' },
    { _id: other, tenant, name: 'Other', code: 'OTHER' },
  ]);
  await WarehouseStock.create({ warehouse: source, tenant, subProduct: item.subProductId, size: item.sizeId, currentQuantity: 2 });
  const [transfer, hidden] = await StockTransfer.create([
    { tenant, sourceWarehouse: source, destinationWarehouse: destination, transferNumber: 'TRF-1', status: 'confirmed', items: [item] },
    { tenant, sourceWarehouse: destination, destinationWarehouse: other, transferNumber: 'TRF-2', status: 'confirmed', items: [item] },
  ]);
  const grant = { warehouse: source, subjectType: 'user', subject: staff, actions: ['transfer:view', 'transfer:dispatch'] };
  await replaceWarehouseGrant(tenant, grant);
  const app = await startRouter(require('../routes/stockTransfer.routes'), '/api/stock-transfers');
  t.after(() => app.close());
  const token = jwt.sign({ userId: String(staff), role: 'tenant_staff', tenant: String(tenant) }, process.env.JWT_SECRET);
  const req = (suffix, method = 'GET', body) => fetch(app.url(`/api/stock-transfers${suffix}`), {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const list = await (await req('')).json();
  assert.deepEqual(list.data.map(row => row.transferNumber), ['TRF-1']);
  assert.equal(list.stats.confirmed, 1);
  const detail = await (await req(`/${transfer._id}`)).json();
  assert.deepEqual(detail.data.warehouseAccess, { dispatch: true, receive: false });
  assert.equal(Object.hasOwn(detail.data.sourceWarehouse, 'managers'), false);
  assert.equal(Object.hasOwn(detail.data.sourceWarehouse, 'contact'), false);
  assert.equal((await req(`/${hidden._id}`)).status, 404);
  assert.equal((await req(`/${hidden._id}/send`, 'POST')).status, 403);
  await WarehouseStock.updateOne({ tenant, warehouse: source }, { $set: { currentQuantity: 1 } });
  const insufficient = await req(`/${transfer._id}/send`, 'POST');
  assert.equal(insufficient.status, 400);
  assert.equal((await insufficient.json()).message, 'Source stock is insufficient for this transfer');
  await WarehouseStock.updateOne({ tenant, warehouse: source }, { $set: { currentQuantity: 2 } });
  const dispatch = await req(`/${transfer._id}/send`, 'POST');
  assert.equal(dispatch.status, 200, await dispatch.clone().text());
  const receipt = { lines: [{ itemIndex: 0, quantity: 2 }], requestId: 'receive-2' };
  assert.equal((await req(`/${transfer._id}/receive`, 'POST', receipt)).status, 403);
  await replaceWarehouseGrant(tenant, { ...grant, warehouse: destination, actions: ['transfer:receive'] });
  const receive = await req(`/${transfer._id}/receive`, 'POST', receipt);
  assert.equal(receive.status, 200, await receive.clone().text());
  assert.equal((await receive.json()).data.status, 'completed');
  assert.equal((await WarehouseStock.findOne({ tenant, warehouse: destination })).currentQuantity, 2);
});
