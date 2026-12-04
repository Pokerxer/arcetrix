const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const jwt = require('jsonwebtoken');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');
const { startRouter } = require('./helpers/routeAuthHarness');
const Tenant = require('../models/Tenant');
const Warehouse = require('../models/Warehouse');
const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
const WarehouseStock = require('../models/WarehouseStock');
const Role = require('../models/Role');
const User = require('../models/User');
const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const InventoryMovement = require('../models/InventoryMovement');
require('../models/Category');
const { replaceWarehouseGrant, revokeWarehouseGrant, loadWarehouseAccess } = require('../services/warehouseAccess');
const { getListingDetails } = require('../services/listingDetailsAccess');

test('an owner-approved role assignment scopes warehouse quantities and revocation takes effect on the next read', { skip: !uri }, async t => {
  await connectVenueMongo(t, 'warehouse_access');
  const id = () => new Types.ObjectId();
  const tenant = id();
  const warehouse = id();
  const otherWarehouse = id();
  const role = id();
  const member = id();
  const otherMember = id();
  const listing = id();
  const product = id();
  const size = id();
  const actor = { _id: member, tenant, role: 'tenant_staff', customRole: role, customPermissions: ['subproducts:write'] };
  await Tenant.collection.insertOne({
    _id: tenant, name: 'Test tenant', status: 'approved', isActive: true,
    plan: 'venue', subscriptionStatus: 'active',
  });
  await Warehouse.create([
    { _id: warehouse, tenant, name: 'Assigned Warehouse', code: 'NORTH' },
    { _id: otherWarehouse, tenant, name: 'Other Warehouse', code: 'SOUTH' },
  ]);
  await Role.create({
    _id: role, tenant, scope: 'tenant', name: 'Listing Editors',
    permissions: ['inventory:read', 'inventory:adjust', 'subproducts:write'],
  });
  await User.collection.insertMany([member, otherMember].map(_id => ({
    _id, tenant, role: 'tenant_staff', status: 'active', customRole: role,
  })));
  await Product.collection.insertOne({ _id: product, name: 'Test listing' });
  await SubProduct.collection.insertOne({ _id: listing, tenant, product, sku: 'LIST', totalStock: 100, sizes: [size] });
  await Size.collection.insertOne({ _id: size, tenant, subproduct: listing, size: '75cl' });
  await WarehouseStock.create([
    { tenant, warehouse, subProduct: listing, size, currentQuantity: 5, reservedQuantity: 1 },
    { tenant, warehouse: otherWarehouse, subProduct: listing, size, currentQuantity: 95 },
  ]);
  await InventoryMovement.create([
    {
      tenant, warehouse, subProduct: listing, size, performedBy: member,
      type: 'transfer_out', category: 'transfer', quantity: 2, quantityBefore: 100, quantityAfter: 98,
      sourceWarehouse: warehouse, destinationWarehouse: otherWarehouse,
    },
    {
      tenant, warehouse: otherWarehouse, subProduct: listing, size, performedBy: member,
      type: 'received', category: 'in', quantity: 95, quantityBefore: 0, quantityAfter: 95,
    },
  ]);
  const grant = { warehouse, subjectType: 'role', subject: role, actions: ['stock:view'], members: [member] };
  await Promise.all([replaceWarehouseGrant(tenant, grant), replaceWarehouseGrant(tenant, grant)]);
  assert.equal(await WarehouseAccessGrant.countDocuments({ tenant }), 1);
  assert.deepEqual((await loadWarehouseAccess({ ...actor, _id: otherMember }))['stock:view'], []);
  assert.deepEqual((await loadWarehouseAccess({ ...actor, customRoleAssignmentId: id() }))['stock:view'], []);

  const read = await getListingDetails(actor, tenant, {});
  assert.deepEqual(read.listings[0].quantities, [
    { warehouseId: warehouse, warehouse: 'Assigned Warehouse', onHand: 5, available: 4 },
  ]);
  assert.equal(Object.hasOwn(read.listings[0], 'totalStock'), false);

  const api = await startRouter(require('../routes/warehouse.routes'), '/api/warehouses');
  const inventoryApi = await startRouter(require('../routes/inventory.routes'), '/api/inventory');
  t.after(() => api.close());
  t.after(() => inventoryApi.close());
  const token = jwt.sign({ userId: String(member), tenant: String(tenant), role: 'tenant_staff' }, process.env.JWT_SECRET);
  const headers = { Authorization: `Bearer ${token}` };
  const download = () => fetch(api.url('/api/warehouses/stock/all?format=csv'), { headers });
  async function inventory(path) {
    const response = await fetch(inventoryApi.url(`/api/inventory/${path}`), { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return (await response.json()).data;
  }
  const csv = await download();
  assert.equal(csv.status, 200);
  assert.equal(csv.headers.get('cache-control'), 'private, no-store');
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  const content = await csv.text();
  assert.match(content, /"Assigned Warehouse","LIST","Test listing","75cl",5,1/);
  assert.doesNotMatch(content, /Other Warehouse/);
  assert.equal((await inventory('valuation')).totalUnits, 5);
  assert.deepEqual((await inventory('low-stock')).map(row => row.totalStock), [5]);
  const movementReport = await inventory('movements');
  assert.equal(movementReport.total, 1);
  const [visible] = movementReport.movements;
  assert.equal(visible.quantity, 2);
  assert.equal(Object.hasOwn(visible, 'quantityAfter'), false);
  assert.equal(Object.hasOwn(visible, 'destinationWarehouse'), false);
  const summary = await inventory(`summary/${listing}`);
  assert.equal(summary.subProduct.totalStock, 5);
  assert.equal(summary.totals.received, 0);

  await revokeWarehouseGrant(tenant, grant);
  const revoked = await getListingDetails(actor, tenant, {});
  assert.equal(Object.hasOwn(revoked.listings[0], 'quantities'), false);
  const revokedCsv = await download();
  assert.equal(revokedCsv.status, 200);
  assert.equal(await revokedCsv.text(), '"Warehouse","SKU","Product","Size","On hand","Reserved"\r\n');
  assert.equal((await inventory('valuation')).totalUnits, 0);
  assert.equal((await inventory('movements')).total, 0);

  const adjust = (location, expectedQuantity) => fetch(inventoryApi.url('/api/inventory/adjust'), {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      warehouseId: location, subProductId: listing, sizeId: size,
      targetQuantity: expectedQuantity + 1, expectedQuantity, reason: 'Inventory count', requestId: 'local-count-check',
    }),
  });
  await replaceWarehouseGrant(tenant, grant);
  assert.equal((await adjust(warehouse, 5)).status, 403, 'stock viewing alone cannot adjust');
  await replaceWarehouseGrant(tenant, { ...grant, actions: ['stock:view', 'stock:adjust'] });
  await replaceWarehouseGrant(tenant, { ...grant, warehouse: otherWarehouse });
  const getWarehouseData = async path => {
    const response = await fetch(api.url(path), { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return (await response.json()).data;
  };
  assert.equal((await getWarehouseData('/api/warehouses')).length, 2);
  const picker = await getWarehouseData('/api/warehouses?isActive=true&purpose=adjustment');
  assert.deepEqual(picker.map(location => location._id), [String(warehouse)]);
  assert.equal(Object.hasOwn(picker[0], 'managers'), false);
  const pickerRows = await getWarehouseData('/api/warehouses/stock/all?purpose=adjustment');
  assert.deepEqual(pickerRows.map(row => row.warehouseId), [String(warehouse)]);
  assert.equal((await adjust(otherWarehouse, 95)).status, 403);
  const allowedAdjustment = await adjust(warehouse, 5);
  assert.equal(allowedAdjustment.status, 201, await allowedAdjustment.clone().text());
  assert.equal((await WarehouseStock.findOne({ tenant, warehouse: otherWarehouse })).currentQuantity, 95);
  assert.equal((await WarehouseStock.findOne({ tenant, warehouse })).currentQuantity, 6);
});
