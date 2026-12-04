'use strict';
// Staff access to purchase orders (owner decision 2026-12-03): tenant_staff may
// VIEW and RECEIVE purchase orders delivering to a location where they hold
// `purchase:view` / `purchase:receive` grants. Creating, editing, approving,
// validating (posting stock) and billing stay owner/admin (route guards).
const mongoose = require('mongoose');
const { ForbiddenError } = require('../utils/errors');
const { loadWarehouseAccess } = require('./warehouseAccess');

const isStaff = user => user?.role === 'tenant_staff';
const idOf = value => (value ? String(value._id ?? value) : '');

/** Staff only: warehouse ids per purchase action. Null for everyone else. */
async function loadPurchaseGrants(user) {
  if (!isStaff(user)) return null;
  const access = await loadWarehouseAccess(user, ['purchase:view', 'purchase:receive']);
  return { view: access['purchase:view'], receive: access['purchase:receive'] };
}

/** Pure: the `warehouse` filter for a staff PO list, or null (no narrowing). */
function purchaseListFilter(user, grants, requested) {
  if (!isStaff(user)) return null;
  let allowed = [...new Set([...(grants?.view ?? []), ...(grants?.receive ?? [])])];
  if (requested !== undefined) allowed = allowed.filter(id => id === String(requested));
  return { $in: allowed.map(id => new mongoose.Types.ObjectId(id)) };
}

/** Pure: staff must hold the grant on `warehouse`; owners/admins pass. */
function assertPurchaseAccess(user, allowedIds, warehouse) {
  if (!isStaff(user)) return;
  if (!warehouse || !allowedIds.includes(idOf(warehouse))) {
    throw new ForbiddenError('Purchase access is required for this location');
  }
}

/** Pure: staff never see the vendor's bank details. */
function staffPurchaseView(user, po, grants) {
  if (!isStaff(user) || !po) return po;
  const canReceiveAtLocation = Boolean(grants?.receive.includes(idOf(po.warehouse)));
  if (!po.vendor || typeof po.vendor !== 'object') return { ...po, canReceiveAtLocation };
  const { bankDetails, ...vendor } = po.vendor;
  return { ...po, vendor, canReceiveAtLocation };
}

module.exports = { loadPurchaseGrants, purchaseListFilter, assertPurchaseAccess, staffPurchaseView };
