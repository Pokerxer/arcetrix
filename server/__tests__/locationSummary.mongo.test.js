// Phase 4 of the multi-shop plan: the Shops & Locations list shows, per
// location, the POS registers that draw stock from it and how many staff hold
// a grant there.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
const WarehouseStock = require('../models/WarehouseStock');
const { locationSummary } = require('../services/locationSummary.service');

test('each location lists its registers (incl. built-in Retail) and staff count', { skip: !uri }, async t => {
  await connectVenueMongo(t, 'location_summary');
  const id = () => new Types.ObjectId();
  const tenant = id(); const wuse = id(); const maitama = id(); const depot = id();
  const shopW = id(); const shopOld = id(); const a = id(); const b = id(); const gone = id();
  await Tenant.collection.insertOne({
    _id: tenant, status: 'approved', isActive: true,
    posSettings: {
      retailWarehouse: wuse,
      shops: [
        { _id: shopW, name: 'Wuse Bar', mode: 'retail', warehouse: wuse, active: true },
        { _id: shopOld, name: 'Old Till', mode: 'retail', warehouse: maitama, active: false },
      ],
    },
  });
  await Warehouse.create([
    { _id: wuse, tenant, name: 'Wuse', code: 'WUSE', type: 'store', isDefault: true },
    { _id: maitama, tenant, name: 'Maitama', code: 'MAIT', type: 'store' },
    { _id: depot, tenant, name: 'Depot', code: 'DEP', type: 'warehouse' },
  ]);
  await User.collection.insertMany([
    { _id: a, tenant, status: 'active', role: 'tenant_staff', firstName: 'A', email: 'a@x.test' },
    { _id: b, tenant, status: 'active', role: 'tenant_staff', firstName: 'B', email: 'b@x.test' },
  ]);
  const grant = (warehouse, subject, actions) => ({
    _id: `${tenant}:${warehouse}:user:${subject}`, tenant, warehouse, subjectType: 'user', subject, actions,
  });
  await WarehouseAccessGrant.create([
    grant(wuse, a, ['location:pos_sell']),
    grant(wuse, b, ['stock:view']),
    grant(maitama, a, ['stock:view']),
    grant(depot, gone, ['stock:view']), // a deleted person is not staff
  ]);

  await WarehouseStock.collection.insertMany([
    { tenant, warehouse: wuse, subProduct: id(), size: id(), currentQuantity: 7, reservedQuantity: 2 },
    { tenant, warehouse: wuse, subProduct: id(), size: id(), currentQuantity: 5, reservedQuantity: 0 },
    { tenant: id(), warehouse: wuse, subProduct: id(), size: id(), currentQuantity: 99 }, // another tenant
  ]);

  const byId = new Map((await locationSummary(tenant)).map(row => [String(row.warehouse), row]));
  assert.deepEqual(byId.get(String(wuse)).registers.map(r => r.shopId).sort(), ['retail', String(shopW)].sort());
  assert.equal(byId.get(String(wuse)).registers.find(r => r.shopId === 'retail').name, 'Retail');
  assert.equal(byId.get(String(wuse)).staffCount, 2);
  assert.deepEqual(byId.get(String(maitama)).registers, [], 'inactive registers are not counted');
  assert.equal(byId.get(String(maitama)).staffCount, 1);
  assert.equal(byId.get(String(depot)).staffCount, 0);
  assert.equal(byId.get(String(wuse)).units, 12, 'on-hand units, this tenant only');
  assert.equal(byId.get(String(depot)).units, 0);
});
