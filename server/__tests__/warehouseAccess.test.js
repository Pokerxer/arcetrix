const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const tenant = new mongoose.Types.ObjectId();
const warehouse = new mongoose.Types.ObjectId();
const user = new mongoose.Types.ObjectId();
const role = new mongoose.Types.ObjectId();
const actor = { _id: user, role: 'tenant_admin', tenant, customRole: role };

test('the warehouse access manager requires a tenant owner or admin acting in their own tenant', () => {
  const { warehouseAccessOwner } = require('../services/warehouseAccess');
  assert.equal(String(warehouseAccessOwner({ user: { ...actor, role: 'tenant_owner' }, tenant: { _id: tenant } })), String(tenant));
  // Owner decision 2026-12-03: tenant admins also set staff location permissions.
  assert.equal(String(warehouseAccessOwner({ user: actor, tenant: { _id: tenant } })), String(tenant));
  assert.throws(() => warehouseAccessOwner({ user: { ...actor, role: 'tenant_staff' }, tenant: { _id: tenant } }), { statusCode: 403 });
  assert.throws(() => warehouseAccessOwner({ user: actor, tenant: { _id: warehouse } }), { statusCode: 403 });
  assert.throws(() => warehouseAccessOwner({ user: { ...actor, role: 'tenant_owner' }, tenant: { _id: warehouse } }), { statusCode: 403 });
  assert.throws(() => warehouseAccessOwner({ user: { role: 'super_admin' }, tenant: { _id: tenant } }), { statusCode: 403 });
});

test('warehouse actions resolve from direct grants and owner-approved members of active roles', () => {
  const { warehouseIdsForAction } = require('../services/warehouseAccess');
  const secondWarehouse = new mongoose.Types.ObjectId();
  const thirdWarehouse = new mongoose.Types.ObjectId();
  const unrelatedWarehouse = new mongoose.Types.ObjectId();
  const grants = [
    { warehouse, subjectType: 'user', subject: user, actions: ['stock:view'] },
    { warehouse: secondWarehouse, subjectType: 'role', subject: role, memberAssignments: [{ user, assignment: null }], actions: ['stock:view', 'transfer:receive'] },
    { warehouse: thirdWarehouse, subjectType: 'role', subject: role, memberAssignments: [], actions: ['stock:view'] },
    { warehouse: unrelatedWarehouse, subjectType: 'user', subject: role, actions: ['stock:view'] },
  ];
  assert.deepEqual(warehouseIdsForAction(actor, grants, 'stock:view', role), [String(warehouse), String(secondWarehouse)]);
  assert.deepEqual(warehouseIdsForAction(actor, grants, 'stock:view', null), [String(warehouse)]);
  assert.deepEqual(warehouseIdsForAction(actor, grants, 'transfer:receive', role), [String(secondWarehouse)]);
  assert.deepEqual(warehouseIdsForAction({ ...actor, customRoleAssignmentId: new mongoose.Types.ObjectId() }, grants, 'stock:view', role), [String(warehouse)]);
  assert.deepEqual(warehouseIdsForAction({ ...actor, role: 'tenant_owner' }, [], 'purchase:create', null), []);
});

test('warehouse grants reject malformed actions and unapproved role members', async (t) => {
  const { validateWarehouseGrant } = require('../services/warehouseAccess');
  const Warehouse = require('../models/Warehouse');
  const Role = require('../models/Role');
  const User = require('../models/User');
  t.mock.method(Warehouse, 'exists', async filter => {
    assert.equal(String(filter.tenant), String(tenant));
    return { _id: warehouse };
  });
  t.mock.method(Role, 'exists', async filter => {
    assert.equal(String(filter.tenant), String(tenant));
    assert.equal(filter.scope, 'tenant');
    return { _id: role };
  });
  t.mock.method(User, 'find', filter => {
    assert.equal(String(filter.tenant), String(tenant));
    assert.equal(String(filter.customRole), String(role));
    return { select: () => ({ lean: async () => [] }) };
  });

  const input = { warehouse, subjectType: 'role', subject: role, actions: ['stock:view'], members: [user] };
  await assert.rejects(validateWarehouseGrant(tenant, { ...input, actions: ['orders:write'] }), { statusCode: 400 });
  await assert.rejects(validateWarehouseGrant(tenant, input), { statusCode: 400 });
});

test('warehouse grants accept only registers bound to the granted location', async (t) => {
  const { validateWarehouseGrant } = require('../services/warehouseAccess');
  const Warehouse = require('../models/Warehouse');
  const User = require('../models/User');
  const Tenant = require('../models/Tenant');
  const ownRegister = String(new mongoose.Types.ObjectId());
  const otherRegister = String(new mongoose.Types.ObjectId());
  t.mock.method(Warehouse, 'exists', async () => ({ _id: warehouse }));
  t.mock.method(User, 'exists', async () => ({ _id: user }));
  t.mock.method(Tenant, 'findById', () => ({ select: () => ({ lean: async () => ({ posSettings: { shops: [
    { _id: ownRegister, warehouse },
    { _id: otherRegister, warehouse: new mongoose.Types.ObjectId() },
  ] } }) }) }));
  const input = { warehouse, subjectType: 'user', subject: user, actions: ['location:pos_sell'] };
  assert.deepEqual((await validateWarehouseGrant(tenant, input)).registers, []);
  assert.deepEqual((await validateWarehouseGrant(tenant, { ...input, registers: [ownRegister, 'retail', ownRegister] })).registers, [ownRegister, 'retail']);
  await assert.rejects(validateWarehouseGrant(tenant, { ...input, registers: [otherRegister] }), { statusCode: 400 });
  await assert.rejects(validateWarehouseGrant(tenant, { ...input, registers: [{ $ne: null }] }), { statusCode: 400 });
  await assert.rejects(validateWarehouseGrant(tenant, { ...input, registers: 'retail' }), { statusCode: 400 });
});

test('location grants keep their register restriction per warehouse', () => {
  const { grantsForAction } = require('../services/warehouseAccess');
  const register = String(new mongoose.Types.ObjectId());
  const grants = [
    { warehouse, subjectType: 'user', subject: user, actions: ['location:pos_sell'], registers: [register] },
    { warehouse, subjectType: 'role', subject: role, memberAssignments: [{ user, assignment: null }], actions: ['location:pos_sell'], registers: [] },
  ];
  assert.deepEqual(grantsForAction(actor, grants.slice(0, 1), 'location:pos_sell', role), [{ warehouse: String(warehouse), registers: [register] }]);
  assert.deepEqual(grantsForAction(actor, grants, 'location:pos_sell', role), [{ warehouse: String(warehouse), registers: [] }], 'an unrestricted grant widens to every register');
});

test('grantedLocationActions lists the location actions a staff member holds anywhere', async (t) => {
  const { grantedLocationActions } = require('../services/warehouseAccess');
  const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
  const Role = require('../models/Role');
  const staff = { _id: user, role: 'tenant_staff', tenant };
  t.mock.method(Role, 'exists', async () => null);
  t.mock.method(WarehouseAccessGrant, 'find', (filter) => {
    assert.equal(String(filter.tenant), String(tenant));
    return { lean: async () => [{ warehouse, subjectType: 'user', subject: user, actions: ['purchase:view', 'stock:view'] }] };
  });
  assert.deepEqual((await grantedLocationActions(staff)).sort(), ['purchase:view', 'stock:view']);

  t.mock.method(WarehouseAccessGrant, 'find', () => ({ lean: async () => [] }));
  assert.deepEqual(await grantedLocationActions(staff), []);
  // Owners/admins and platform users bypass grants — nothing to list, no query needed.
  assert.deepEqual(await grantedLocationActions({ ...staff, role: 'tenant_owner' }), []);
  assert.deepEqual(await grantedLocationActions({ role: 'super_admin' }), []);
});
