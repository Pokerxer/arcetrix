// Phase 2 of the multi-shop plan: tenant staff may only use the POS registers
// of the locations they hold a location POS grant for. Enforcement is opt-in
// per tenant — it switches on once the tenant has any grant carrying a
// location:pos_* / location:sales_view action, so live cashiers are not locked
// out on deploy.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const jwt = require('jsonwebtoken');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');
const { startRouter } = require('./helpers/routeAuthHarness');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
const POSSession = require('../models/POSSession');
const SalesOrder = require('../models/SalesOrder');

async function setup(t, suffix, { grantActions = ['location:pos_sell'], registers } = {}) {
  await connectVenueMongo(t, suffix);
  const id = () => new Types.ObjectId();
  const tenant = id(); const owner = id(); const cashier = id();
  const wuse = id(); const maitama = id();
  const shopW = id(); const shopM = id();
  await Tenant.collection.insertOne({
    _id: tenant, status: 'approved', isActive: true, plan: 'venue', subscriptionStatus: 'active',
    posSettings: {
      retailWarehouse: wuse,
      shops: [
        { _id: shopW, name: 'Wuse Till', mode: 'retail', warehouse: wuse, active: true },
        { _id: shopM, name: 'Maitama Till', mode: 'retail', warehouse: maitama, active: true },
      ],
    },
  });
  await User.collection.insertMany([
    { _id: owner, tenant, status: 'active', role: 'tenant_owner' },
    { _id: cashier, tenant, status: 'active', role: 'tenant_staff', posPermissions: ['pos:sell'] },
  ]);
  await Warehouse.create([
    { _id: wuse, tenant, name: 'Wuse', code: 'WUSE', type: 'store', isDefault: true },
    { _id: maitama, tenant, name: 'Maitama', code: 'MAIT', type: 'store' },
  ]);
  if (grantActions) {
    await WarehouseAccessGrant.create({
      _id: `${tenant}:${wuse}:user:${cashier}`, tenant, warehouse: wuse,
      subjectType: 'user', subject: cashier, actions: grantActions, ...(registers ? { registers } : {}),
    });
  }
  const app = await startRouter(require('../routes/pos.routes'), '/api/pos');
  t.after(() => app.close());
  const posToken = userId => jwt.sign({ type: 'pos', userId: String(userId), tenantId: String(tenant), posPermissions: ['pos:sell'] }, process.env.JWT_SECRET);
  const as = userId => (path, method = 'GET', body) => fetch(app.url(`/api/pos${path}`), {
    method, headers: { Authorization: `Bearer ${posToken(userId)}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const openSession = (shopId, warehouse) => POSSession.create({
    tenant, shopId: String(shopId), shopName: 'x', warehouse, openedBy: owner, status: 'open', terminalType: 'retail',
  });
  // Back-office (admin JWT) token — the shape protectPOSOrAdmin's admin branch accepts.
  const adminToken = userId => jwt.sign({ userId: String(userId), role: 'tenant_staff', tenant: String(tenant) }, process.env.JWT_SECRET);
  const asAdmin = userId => path => fetch(app.url(`/api/pos${path}`), { headers: { Authorization: `Bearer ${adminToken(userId)}` } });
  return { cashierAdminReq: asAdmin(cashier), tenant, owner, cashier, wuse, maitama, shopW: String(shopW), shopM: String(shopM), cashierReq: as(cashier), ownerReq: as(owner), openSession };
}

test('an assigned cashier opens their own location register', { skip: !uri }, async t => {
  const { cashierReq, shopW } = await setup(t, 'pla_own');
  const res = await cashierReq('/sessions/open', 'POST', { shopId: shopW, openingCash: 0 });
  assert.equal(res.status, 201, await res.clone().text());
});

test('a cashier gets 403 on another location register', { skip: !uri }, async t => {
  const { cashierReq, shopM } = await setup(t, 'pla_other');
  const res = await cashierReq('/sessions/open', 'POST', { shopId: shopM, openingCash: 0 });
  assert.equal(res.status, 403, await res.clone().text());
  assert.equal(await POSSession.countDocuments({ shopId: shopM }), 0);
  const read = await cashierReq(`/sessions/current?shopId=${shopM}`);
  assert.equal(read.status, 403, 'reads of another location register are refused too');
});

test('the shop list only offers the registers the cashier is assigned to', { skip: !uri }, async t => {
  const { cashierReq, ownerReq, shopW, shopM } = await setup(t, 'pla_list');
  const mine = await (await cashierReq('/shops')).json();
  assert.deepEqual(mine.data.shops.map(s => String(s._id)), [shopW]);
  const all = await (await ownerReq('/shops')).json();
  assert.deepEqual(all.data.shops.map(s => String(s._id)).sort(), [shopW, shopM].sort());
});

test('selling against another location session is refused even with its shopId and sessionId', { skip: !uri }, async t => {
  const { cashierReq, openSession, shopM, maitama } = await setup(t, 'pla_spoof');
  const session = await openSession(shopM, maitama);
  const res = await cashierReq('/orders', 'POST', {
    shopId: shopM, sessionId: String(session._id), paymentMethod: 'cash',
    items: [{ subProductId: String(new Types.ObjectId()), quantity: 1, price: 100 }],
  });
  assert.equal(res.status, 403, await res.clone().text());
});

test('a linked sales order shipping from an unassigned location is refused', { skip: !uri }, async t => {
  const { cashierReq, openSession, shopW, wuse, maitama, tenant } = await setup(t, 'pla_linked');
  await openSession(shopW, wuse);
  const so = new Types.ObjectId();
  await SalesOrder.collection.insertOne({ _id: so, tenant, warehouseId: maitama, status: 'confirmed', orderNumber: 'SO-1' });
  const res = await cashierReq('/orders', 'POST', {
    shopId: shopW, paymentMethod: 'cash', linkedSalesOrderId: String(so),
    items: [{ subProductId: String(new Types.ObjectId()), quantity: 1, price: 100 }],
  });
  assert.equal(res.status, 403, await res.clone().text());
  assert.match((await res.json()).message, /Maitama/);
});

test('a manage-only grant opens the register but cannot sell on it', { skip: !uri }, async t => {
  const { cashierReq, openSession, shopW, wuse } = await setup(t, 'pla_manage', { grantActions: ['location:pos_manage'] });
  const opened = await cashierReq('/sessions/open', 'POST', { shopId: shopW, openingCash: 0 });
  assert.equal(opened.status, 201, await opened.clone().text());
  await POSSession.deleteMany({});
  await openSession(shopW, wuse);
  const sold = await cashierReq('/orders', 'POST', {
    shopId: shopW, paymentMethod: 'cash', items: [{ subProductId: String(new Types.ObjectId()), quantity: 1, price: 100 }],
  });
  assert.equal(sold.status, 403, await sold.clone().text());
});

test('a register-restricted grant covers only the listed registers at that location', { skip: !uri }, async t => {
  const { cashierReq, shopW } = await setup(t, 'pla_registers', { registers: ['retail'] });
  const denied = await cashierReq('/sessions/open', 'POST', { shopId: shopW, openingCash: 0 });
  assert.equal(denied.status, 403, await denied.clone().text());
  const allowed = await cashierReq('/sessions/open', 'POST', { shopId: 'retail', openingCash: 0 });
  assert.equal(allowed.status, 201, await allowed.clone().text());
});

test('a tenant with no location POS grants keeps today\'s behaviour', { skip: !uri }, async t => {
  const { cashierReq, shopM } = await setup(t, 'pla_optin', { grantActions: ['stock:view'] });
  const res = await cashierReq('/sessions/open', 'POST', { shopId: shopM, openingCash: 0 });
  assert.equal(res.status, 201, await res.clone().text());
  const list = await (await cashierReq('/shops')).json();
  assert.equal(list.data.shops.length, 2);
});

test('owners bypass location enforcement', { skip: !uri }, async t => {
  const { ownerReq, shopM } = await setup(t, 'pla_owner');
  const res = await ownerReq('/sessions/open', 'POST', { shopId: shopM, openingCash: 0 });
  assert.equal(res.status, 201, await res.clone().text());
});

test('staff on a back-office login are scoped to their location registers too', { skip: !uri }, async t => {
  const { cashierAdminReq, shopW, shopM } = await setup(t, 'pla_backoffice');
  assert.equal((await cashierAdminReq('/orders?shopId=all')).status, 403, 'all-shops review is owner/admin only once enforced');
  assert.equal((await cashierAdminReq(`/orders?shopId=${shopM}`)).status, 403);
  const own = await cashierAdminReq(`/orders?shopId=${shopW}`);
  assert.equal(own.status, 200, await own.clone().text());
  const list = await (await cashierAdminReq('/shops')).json();
  assert.deepEqual(list.data.shops.map(s => String(s._id)), [shopW]);
});

test('staff on a back-office login keep all-shops review while the tenant has not opted in', { skip: !uri }, async t => {
  const { cashierAdminReq } = await setup(t, 'pla_backoffice_optin', { grantActions: ['stock:view'] });
  const res = await cashierAdminReq('/orders?shopId=all');
  assert.equal(res.status, 200, await res.clone().text());
});

// Phase 4: the till hides the built-in Retail register from a cashier who may
// not use it, so the shop list says whether Retail is permitted.
test('the shop list says whether the built-in Retail register is permitted', { skip: !uri }, async t => {
  const restricted = await setup(t, 'pla_retail_no', { registers: [] });
  assert.equal((await (await restricted.cashierReq('/shops')).json()).data.retailAllowed, true,
    'an unrestricted grant at the retail location covers Retail');
});

test('Retail is not permitted when the grant lists only other registers', { skip: !uri }, async t => {
  const { cashierReq, ownerReq, cashier, shopW } = await setup(t, 'pla_retail_list');
  await WarehouseAccessGrant.updateOne({ subject: cashier }, { $set: { registers: [shopW] } });
  assert.equal((await (await cashierReq('/shops')).json()).data.retailAllowed, false);
  assert.equal((await (await ownerReq('/shops')).json()).data.retailAllowed, true, 'owners keep Retail');
});

test('Retail stays permitted while the tenant has not opted in', { skip: !uri }, async t => {
  const { cashierReq } = await setup(t, 'pla_retail_optin', { grantActions: ['stock:view'] });
  assert.equal((await (await cashierReq('/shops')).json()).data.retailAllowed, true);
});
