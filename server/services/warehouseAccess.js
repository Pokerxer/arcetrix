const mongoose = require('mongoose');
const Warehouse = require('../models/Warehouse');
const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
const Role = require('../models/Role');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const actions = require('../config/warehouseActions');
const { ForbiddenError, NotFoundError, ValidationError } = require('../utils/errors');
const { normalizeTenantId } = require('../utils/tenantContext');

const businessRoles = ['tenant_owner', 'tenant_admin', 'tenant_staff'];
const tenantPeople = { role: { $in: businessRoles }, status: 'active' };
const roleScope = { scope: 'tenant', isActive: { $ne: false } };
const idString = normalizeTenantId;
const isApprovedMember = (user, member) => idString(member.user) === idString(user._id)
  && idString(member.assignment) === idString(user.customRoleAssignmentId);

function warehouseAccessOwner(req) {
  const tenant = idString(req.user?.tenant);
  // Owner decision 2026-12-03: owners AND tenant admins set staff location permissions.
  if (!['tenant_owner', 'tenant_admin'].includes(req.user?.role) || !tenant || tenant !== idString(req.tenant?._id)) {
    throw new ForbiddenError('Only the tenant owner or an admin can manage location access');
  }
  return tenant;
}

function grantIdentity(tenant, warehouse, subjectType, subject) {
  if (![tenant, warehouse, subject].every(value => mongoose.isObjectIdOrHexString(value))
    || !['user', 'role'].includes(subjectType)) {
    throw new ValidationError('Choose a warehouse and a person or role');
  }
  return [tenant, warehouse, subjectType, subject].map(value => String(value).toLowerCase()).join(':');
}

const registerKey = /^(retail|[a-f\d]{24})$/i;

// Registers narrow a grant's location:* actions to some POS registers at its
// warehouse. Each must be 'retail' or a configured register bound to that
// warehouse — a register elsewhere would silently widen the grant.
async function validateRegisters(tenant, warehouse, registers) {
  if (!Array.isArray(registers) || registers.some(key => typeof key !== 'string' || !registerKey.test(key))) {
    throw new ValidationError('Choose valid POS registers for this location');
  }
  const unique = [...new Set(registers.map(key => key.toLowerCase()))];
  const custom = unique.filter(key => key !== 'retail');
  if (custom.length) {
    const record = await Tenant.findById(tenant).select('posSettings.shops').lean();
    const here = new Set((record?.posSettings?.shops ?? [])
      .filter(shop => idString(shop.warehouse) === idString(warehouse))
      .map(shop => idString(shop._id).toLowerCase()));
    if (custom.some(key => !here.has(key))) throw new ValidationError('Choose POS registers at this location');
  }
  return unique;
}

async function validateWarehouseGrant(tenant, input) {
  const { warehouse, subjectType, subject, actions: requested, members = [], registers = [] } = input ?? {};
  const _id = grantIdentity(tenant, warehouse, subjectType, subject);
  if (!Array.isArray(requested) || !requested.length
    || requested.some(action => typeof action !== 'string' || !Object.hasOwn(actions, action))) {
    throw new ValidationError('Choose at least one valid warehouse permission');
  }
  if (!Array.isArray(members) || members.some(member => !mongoose.isObjectIdOrHexString(member))
    || (subjectType === 'user' && members.length)) {
    throw new ValidationError('Choose valid members for this role grant');
  }
  const memberIds = [...new Set(members.map(member => String(member).toLowerCase()))];
  const [warehouseRecord, subjectRecord] = await Promise.all([
    Warehouse.exists({ _id: warehouse, tenant }),
    subjectType === 'user'
      ? User.exists({ _id: subject, tenant, ...tenantPeople })
      : Role.exists({ _id: subject, tenant, ...roleScope }),
  ]);
  if (!warehouseRecord || !subjectRecord) throw new NotFoundError('Warehouse or assignment recipient not found');
  const roster = memberIds.length ? await User.find({
    _id: { $in: memberIds }, tenant, customRole: subject, ...tenantPeople,
  }).select('_id +customRoleAssignmentId').lean() : [];
  if (roster.length !== memberIds.length) throw new ValidationError('Choose active members of this tenant role');
  const memberAssignments = roster.map(member => ({ user: member._id, assignment: member.customRoleAssignmentId ?? null }));
  const registerKeys = await validateRegisters(tenant, warehouse, registers);
  return {
    _id, tenant, warehouse, subjectType, subject, actions: [...new Set(requested)],
    members: memberIds, memberAssignments, registers: registerKeys,
  };
}

function matchingGrants(user, grants, action, activeRole) {
  const userId = idString(user._id);
  const roleId = idString(activeRole);
  return grants.filter(grant => grant.actions.includes(action) && (
    grant.subjectType === 'user'
      ? idString(grant.subject) === userId
      : roleId && idString(grant.subject) === roleId
        && grant.memberAssignments?.some(member => isApprovedMember(user, member))
  ));
}

function warehouseIdsForAction(user, grants, action, activeRole) {
  return [...new Set(matchingGrants(user, grants, action, activeRole).map(grant => idString(grant.warehouse)))];
}

// Per warehouse, the registers an action covers; [] = every register there.
// Two grants on one warehouse union, and an unrestricted one wins.
function grantsForAction(user, grants, action, activeRole) {
  const byWarehouse = new Map();
  for (const grant of matchingGrants(user, grants, action, activeRole)) {
    const warehouse = idString(grant.warehouse);
    const registers = (grant.registers ?? []).map(String);
    const seen = byWarehouse.get(warehouse);
    if (!seen) byWarehouse.set(warehouse, registers);
    else if (seen.length && registers.length) byWarehouse.set(warehouse, [...new Set([...seen, ...registers])]);
    else byWarehouse.set(warehouse, []);
  }
  return [...byWarehouse].map(([warehouse, registers]) => ({ warehouse, registers }));
}

async function loadUserGrants(user) {
  const tenant = idString(user?.tenant);
  if (!tenant || !businessRoles.includes(user?.role)) throw new ForbiddenError('Tenant access required');
  const activeRole = user.customRole && await Role.exists({ _id: user.customRole, tenant, ...roleScope });
  const subjects = [{ subjectType: 'user', subject: user._id }];
  if (activeRole) subjects.push({ subjectType: 'role', subject: activeRole._id, members: user._id });
  const grants = await WarehouseAccessGrant.find({ tenant, $or: subjects }).lean();
  return { grants, activeRole: activeRole?._id };
}

async function loadWarehouseAccess(user, requested = Object.keys(actions)) {
  const { grants, activeRole } = await loadUserGrants(user);
  return Object.fromEntries(requested.map(action => [
    action, warehouseIdsForAction(user, grants, action, activeRole),
  ]));
}

// The location actions a staff member holds at ANY location — drives which
// staff screens (e.g. Purchases) the dashboard shows. Owners/admins bypass grants.
async function grantedLocationActions(user) {
  if (user?.role !== 'tenant_staff' || !user?.tenant) return [];
  const { grants, activeRole } = await loadUserGrants(user);
  return Object.keys(actions).filter(action => warehouseIdsForAction(user, grants, action, activeRole).length > 0);
}

// Like loadWarehouseAccess, but keeps each grant's register restriction.
async function loadWarehouseGrants(user, requested) {
  const { grants, activeRole } = await loadUserGrants(user);
  return Object.fromEntries(requested.map(action => [
    action, grantsForAction(user, grants, action, activeRole),
  ]));
}

async function listWarehouseAccess(tenant) {
  const [warehouses, people, roles, grants] = await Promise.all([
    Warehouse.find({ tenant }).select('name code isActive').sort('name').lean(),
    User.find({ tenant, ...tenantPeople }).select('firstName lastName email role customRole +customRoleAssignmentId').sort('firstName lastName').lean(),
    Role.find({ tenant, ...roleScope }).select('name').sort('name').lean(),
    WarehouseAccessGrant.find({ tenant }).lean(),
  ]);
  const peopleById = new Map(people.map(person => [idString(person._id), person]));
  const activeRoles = new Set(roles.map(role => idString(role._id)));
  // Actions no longer grantable (purchase:create/approve, removed 2026-12-03) are
  // dropped so the editor re-saves an old grant without a validation error.
  const publicGrants = grants.map(({ warehouse, subjectType, subject, actions: granted, registers = [], memberAssignments = [] }) => ({
    warehouse, subjectType, subject, actions: granted.filter(action => Object.hasOwn(actions, action)), registers,
    members: activeRoles.has(idString(subject)) && subjectType === 'role'
      ? memberAssignments.filter(member => {
        const person = peopleById.get(idString(member.user));
        return person && idString(person.customRole) === idString(subject) && isApprovedMember(person, member);
      }).map(member => member.user)
      : [],
  }));
  return {
    warehouses,
    people: people.map(({ _id, firstName, lastName, email, role, customRole }) => ({ _id, firstName, lastName, email, role, customRole })),
    roles, grants: publicGrants, actions,
  };
}

async function replaceWarehouseGrant(tenant, body) {
  const { _id, ...grant } = await validateWarehouseGrant(tenant, body);
  const filter = { _id, tenant };
  try {
    return await WarehouseAccessGrant.findOneAndUpdate(filter, { $set: grant }, {
      upsert: true, returnDocument: 'after', runValidators: true,
    }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    return WarehouseAccessGrant.findOneAndUpdate(filter, { $set: grant }, {
      upsert: true, returnDocument: 'after', runValidators: true,
    }).lean();
  }
}

function revokeWarehouseGrant(tenant, body) {
  const { warehouse, subjectType, subject } = body ?? {};
  const _id = grantIdentity(tenant, warehouse, subjectType, subject);
  return WarehouseAccessGrant.findOneAndDelete({ _id, tenant }).lean();
}

module.exports = {
  warehouseAccessOwner, validateWarehouseGrant, warehouseIdsForAction, grantsForAction,
  loadWarehouseAccess, loadWarehouseGrants, grantedLocationActions, listWarehouseAccess, replaceWarehouseGrant, revokeWarehouseGrant,
};
