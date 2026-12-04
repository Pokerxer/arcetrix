const POSSession = require('../models/POSSession');
const { resolveShopWarehouse } = require('./posLocation.service');
const { ValidationError, ConflictError, ForbiddenError } = require('../utils/errors');

// ── Location-scoped POS access (multi-shop Phase 2) ─────────────────────────
// A register is usable by restricted staff only when they hold a location
// grant on the register's warehouse (optionally narrowed to some registers).
//   location:pos_sell   → open, read and sell on the register
//   location:pos_manage → open, read and run the drawer, but not sell
//   location:sales_view → read only (GET)
// OPT-IN ROLLOUT: a tenant with no grant carrying any of these actions keeps
// the old behaviour (every cashier uses every register), so deploying this
// locks nobody out. Enforcement starts with the tenant's first such grant.
const POS_LOCATION_ACTIONS = Object.freeze(['location:pos_sell', 'location:pos_manage', 'location:sales_view']);
const OPEN_ACTIONS = ['location:pos_sell', 'location:pos_manage'];
const SELL_ACTIONS = ['location:pos_sell'];

function selectedShop(req) {
  const body = req.body?.shopId;
  const query = req.query?.shopId;
  if (body && query && body !== query) throw new ValidationError('Conflicting POS shops.');
  const key = body ?? query ?? 'retail';
  if (typeof key !== 'string' || !key) throw new ValidationError('Select a POS shop.');
  return key;
}
const REVIEWER_ROLES = ['tenant_owner', 'tenant_admin', 'admin', 'super_admin'];
// Owners/admins review every register. A back-office (admin JWT) login without
// a POS user keeps that too — unless location access is enforced for it.
function canReviewAll(req) {
  return REVIEWER_ROLES.includes(req.user?.role) || (!req.posUser && !req.posLocationAccess);
}
// Registers of the tenant, each with the warehouse it draws stock from.
async function tenantRegisters(tenant) {
  const registers = (tenant?.posSettings?.shops ?? []).filter(shop => shop.active !== false)
    .map(shop => ({ shopId: String(shop._id), warehouse: shop.warehouse ? String(shop.warehouse._id || shop.warehouse) : null }));
  try { registers.push({ shopId: 'retail', warehouse: String(await resolveShopWarehouse(tenant, tenant._id, 'retail')) }); }
  catch { /* no usable retail location: the built-in register is not offered */ }
  return registers;
}

// Pure: grants per action + registers → { shops: shopId → Set(actions), sellWarehouses }.
function buildPOSLocationAccess(registers, grantsByAction) {
  const shops = new Map();
  for (const [action, grants] of Object.entries(grantsByAction)) {
    for (const { warehouse, registers: only } of grants) {
      for (const register of registers) {
        if (register.warehouse !== String(warehouse)) continue;
        if (only?.length && !only.some(key => key.toLowerCase() === register.shopId.toLowerCase())) continue;
        if (!shops.has(register.shopId)) shops.set(register.shopId, new Set());
        shops.get(register.shopId).add(action);
      }
    }
  }
  const sellWarehouses = new Set((grantsByAction['location:pos_sell'] ?? []).map(grant => String(grant.warehouse)));
  return { shops, sellWarehouses };
}

// Called by the POS auth middleware once the user and tenant are known.
// Leaves req.posLocationAccess = null when nothing is enforced.
async function loadPOSLocationAccess(req) {
  req.posLocationAccess = null;
  if (REVIEWER_ROLES.includes(req.user?.role) || !req.user?._id || !req.tenant?._id) return null;
  const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
  const enforced = await WarehouseAccessGrant.exists({ tenant: req.tenant._id, actions: { $in: POS_LOCATION_ACTIONS } });
  if (!enforced) return null;
  const User = require('../models/User');
  const { loadWarehouseGrants } = require('./warehouseAccess');
  const user = await User.findById(req.user._id).select('_id tenant role customRole +customRoleAssignmentId').lean();
  let grantsByAction = {};
  try { grantsByAction = user ? await loadWarehouseGrants(user, POS_LOCATION_ACTIONS) : {}; }
  catch (error) { if (error.statusCode !== 403) throw error; }
  req.posLocationAccess = buildPOSLocationAccess(await tenantRegisters(req.tenant), grantsByAction);
  return req.posLocationAccess;
}

function assertRegisterAccess(req, shopId, actions) {
  const access = req.posLocationAccess;
  if (!access) return;
  const held = access.shops.get(String(shopId));
  if (!held || !actions.some(action => held.has(action))) {
    throw new ForbiddenError('You are not assigned to this POS register\'s location.');
  }
}

// A linked sales order drawing stock from another warehouse than the register's
// needs the sell grant there too — otherwise any till could settle any order.
function assertLinkedOrderLocation(req, orderWarehouse, registerWarehouse, orderWarehouseName) {
  const access = req.posLocationAccess;
  if (!access || !orderWarehouse || String(orderWarehouse) === String(registerWarehouse)) return;
  if (!access.sellWarehouses.has(String(orderWarehouse))) {
    throw new ForbiddenError(`This order ships from ${orderWarehouseName || 'another location'}; you're not assigned there.`);
  }
}

function permittedShops(req, shops) {
  const access = req.posLocationAccess;
  return access ? shops.filter(shop => access.shops.has(String(shop._id))) : shops;
}

function shopFilter(req) {
  const shopId = selectedShop(req);
  if (shopId === 'legacy' && req.posLocationAccess) throw new ForbiddenError('Back-office access required.');
  if (shopId === 'all' || shopId === 'legacy') {
    const legacyClose = shopId === 'legacy' && /\/sessions\/[^/]+\/(close|close-legacy|closing-control)$/.test(req.originalUrl?.split('?')[0] || '');
    if (shopId === 'all' && !canReviewAll(req)) throw new ForbiddenError('Back-office access required.');
    if (req.method && req.method !== 'GET' && !legacyClose) throw new ForbiddenError('Select an individual shop for this action.');
    return shopId === 'legacy' ? { shopId: null } : {};
  }
  // Historical shops remain readable even after their configuration is removed.
  if (shopId !== 'retail' && !/^[a-f\d]{24}$/i.test(shopId)) throw new ValidationError('Invalid POS shop.');
  assertRegisterAccess(req, shopId, !req.method || req.method === 'GET' ? POS_LOCATION_ACTIONS : OPEN_ACTIONS);
  return { shopId };
}
async function resolveOpeningShop(req) {
  const shopId = selectedShop(req);
  if (shopId === 'all' || shopId === 'legacy') throw new ValidationError('Select an active POS shop.');
  assertRegisterAccess(req, shopId, OPEN_ACTIONS);
  const warehouse = await resolveShopWarehouse(req.tenant, req.tenant._id, shopId);
  const shop = req.tenant.posSettings?.shops?.find(s => String(s._id) === shopId);
  return { shopId, shopName: shop?.name || 'Retail', warehouse, terminalType: shop?.mode === 'wholesale' ? 'wholesale' : 'retail' };
}
async function resolveSaleSession(req) {
  const scope = shopFilter(req);
  if (scope.shopId) assertRegisterAccess(req, scope.shopId, SELL_ACTIONS);
  const session = await POSSession.findOne({ tenant: req.tenant._id, ...scope, status: 'open',
    ...(req.body?.sessionId ? { _id: req.body.sessionId } : {}) });
  if (!session) throw new ConflictError('An open session for this shop is required. Refresh the shop and open its session.');
  const shop = await resolveOpeningShop(req);
  if (session.warehouse && String(session.warehouse) !== String(shop.warehouse)) throw new ConflictError('The shop location changed. Close its existing session before selling.');
  return session;
}
async function assertNoLegacyDrawer(tenant) {
  if (await POSSession.findOne({ tenant, shopId: null, status: 'open' })) {
    throw new ConflictError('Close the unassigned legacy session in Sessions > Legacy before opening a shop drawer.');
  }
}
module.exports = {
  selectedShop, shopFilter, resolveOpeningShop, resolveSaleSession, assertNoLegacyDrawer,
  POS_LOCATION_ACTIONS, buildPOSLocationAccess, loadPOSLocationAccess, assertLinkedOrderLocation, permittedShops,
};
