'use strict';
// Owner decision 2026-12-03: staff get purchase VIEW + RECEIVE only, by grant on
// the PO's delivery location. Create/approve stay owner/admin and leave the
// grant editor.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const actions = require('../config/warehouseActions');
const { purchaseListFilter, assertPurchaseAccess, staffPurchaseView } = require('../services/purchaseAccess');

const A = new mongoose.Types.ObjectId();
const B = new mongoose.Types.ObjectId();
const staff = { role: 'tenant_staff' };
const owner = { role: 'tenant_owner' };

test('the grant editor offers purchase view and receive only', () => {
  assert.ok(actions['purchase:view']);
  assert.ok(actions['purchase:receive']);
  assert.equal(actions['purchase:create'], undefined);
  assert.equal(actions['purchase:approve'], undefined);
});

test('owners and admins are not narrowed', () => {
  assert.equal(purchaseListFilter(owner, { view: [], receive: [] }, undefined), null);
});

test('staff see only POs delivering to locations they may view or receive at', () => {
  const filter = purchaseListFilter(staff, { view: [String(A)], receive: [String(B)] }, undefined);
  assert.deepEqual(filter.$in.map(String).sort(), [String(A), String(B)].sort());
});

test("a staff ?warehouse= outside their grants matches nothing", () => {
  assert.deepEqual(purchaseListFilter(staff, { view: [String(A)], receive: [] }, String(B)).$in, []);
  assert.deepEqual(purchaseListFilter(staff, { view: [String(A)], receive: [] }, String(A)).$in.map(String), [String(A)]);
});

test('staff need the grant on the location; owners pass', () => {
  assert.doesNotThrow(() => assertPurchaseAccess(owner, [], A));
  assert.doesNotThrow(() => assertPurchaseAccess(staff, [String(A)], A));
  assert.throws(() => assertPurchaseAccess(staff, [String(A)], B), /Purchase access/);
  assert.throws(() => assertPurchaseAccess(staff, [String(A)], null), /Purchase access/);
});

test("staff never receive the vendor's bank details", () => {
  const view = staffPurchaseView(staff, { vendor: { name: 'CBL', bankDetails: { account: '1' } } });
  assert.equal(view.vendor.bankDetails, undefined);
  assert.equal(view.vendor.name, 'CBL');
  const ownerView = staffPurchaseView(owner, { vendor: { name: 'CBL', bankDetails: { account: '1' } } });
  assert.ok(ownerView.vendor.bankDetails);
});

test('the receiving action follows the grant on the order destination', () => {
  const grants = { view: [String(B)], receive: [String(A)] };
  assert.equal(staffPurchaseView(staff, { warehouse: { _id: A } }, grants).canReceiveAtLocation, true);
  assert.equal(staffPurchaseView(staff, { warehouse: B }, grants).canReceiveAtLocation, false);
});
