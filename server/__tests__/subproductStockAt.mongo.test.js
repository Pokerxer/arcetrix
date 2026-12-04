// Multi-shop Phase 3: the Sub-products table's location switcher asks for
// `?stockAt=<warehouseId>`. Unlike `?warehouseId=` (which keeps only listings
// with stock there), stockAt keeps the whole catalogue and rewrites the stock
// figures to that one location, so items out of stock there still show as 0.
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
const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const Product = require('../models/Product');

async function setup(t, suffix) {
  await connectVenueMongo(t, suffix);
  const id = () => new Types.ObjectId();
  const tenant = id(); const owner = id(); const wuse = id(); const maitama = id(); const otherTenantWh = id();
  const stocked = id(); const empty = id(); const sizeA = id(); const sizeB = id(); const product = id();
  await Tenant.collection.insertOne({ _id: tenant, status: 'approved', isActive: true, plan: 'venue', subscriptionStatus: 'active' });
  await User.collection.insertOne({ _id: owner, tenant, status: 'active', role: 'tenant_owner' });
  await Warehouse.create([
    { _id: wuse, tenant, name: 'Wuse', code: 'WUSE' },
    { _id: maitama, tenant, name: 'Maitama', code: 'MAIT' },
    { _id: otherTenantWh, tenant: id(), name: 'Elsewhere', code: 'ELSE' },
  ]);
  await Product.collection.insertOne({ _id: product, name: 'Hennessy VS' });
  await SubProduct.collection.insertMany([
    { _id: stocked, tenant, product, sku: 'HEN', sizes: [sizeA], totalStock: 50, availableStock: 50, status: 'active' },
    { _id: empty, tenant, product, sku: 'EMP', sizes: [sizeB], totalStock: 30, availableStock: 30, status: 'active' },
  ]);
  await Size.collection.insertMany([
    { _id: sizeA, subproduct: stocked, size: '70cl', stock: 50, availableStock: 50 },
    { _id: sizeB, subproduct: empty, size: '70cl', stock: 30, availableStock: 30 },
  ]);
  await WarehouseStock.create([
    { tenant, warehouse: wuse, subProduct: stocked, size: sizeA, currentQuantity: 12, reservedQuantity: 2 },
    { tenant, warehouse: maitama, subProduct: stocked, size: sizeA, currentQuantity: 38 },
    { tenant, warehouse: maitama, subProduct: empty, size: sizeB, currentQuantity: 30 },
  ]);
  const app = await startRouter(require('../routes/subproduct.routes'), '/api/subproducts');
  t.after(() => app.close());
  const token = jwt.sign({ userId: String(owner), role: 'tenant_owner', tenant: String(tenant) }, process.env.JWT_SECRET);
  const get = qs => fetch(app.url(`/api/subproducts?view=list&limit=50${qs}`), { headers: { Authorization: `Bearer ${token}` } });
  return { get, wuse, otherTenantWh, stocked: String(stocked), empty: String(empty) };
}

test('stockAt keeps the whole catalogue and reports stock at that location only', { skip: !uri }, async t => {
  const { get, wuse, stocked, empty } = await setup(t, 'stock_at');
  const res = await get(`&stockAt=${wuse}`);
  assert.equal(res.status, 200, await res.clone().text());
  const rows = new Map((await res.json()).data.subProducts.map(row => [String(row._id), row]));
  assert.equal(rows.size, 2, 'items out of stock at this location stay listed');
  assert.equal(rows.get(stocked).totalStock, 12);
  assert.equal(rows.get(stocked).availableStock, 10);
  assert.equal(rows.get(stocked).sizes[0].stock, 12);
  assert.equal(rows.get(stocked).sizes[0].availableStock, 10);
  assert.equal(rows.get(empty).totalStock, 0);
  assert.equal(rows.get(empty).sizes[0].stock, 0);
});

test('without stockAt the figures stay all-locations', { skip: !uri }, async t => {
  const { get, stocked } = await setup(t, 'stock_at_all');
  const rows = (await (await get('')).json()).data.subProducts;
  assert.equal(rows.find(row => String(row._id) === stocked).totalStock, 50);
});

test('stockAt refuses a location of another tenant or a malformed id', { skip: !uri }, async t => {
  const { get, otherTenantWh } = await setup(t, 'stock_at_bad');
  assert.equal((await get(`&stockAt=${otherTenantWh}`)).status, 404);
  assert.equal((await get('&stockAt=nope')).status, 400);
});
