'use strict';
// Location billing — owner decisions 2026-12-03 (plan
// docs/superpowers/plans/2026-12-02-multi-shop-locations.md, Phase 6):
//   • ₦12k add-on (`extra_shop`) = one extra SHOP. A shop is a location that has a
//     POS register (the built-in Retail one included) or whose type is 'store'.
//   • Each shop slot carries 2 POS registers, pooled across the tenant.
//   • ₦20k add-on (`extra_warehouse`) = one extra PLAIN warehouse (no register,
//     not a store). No location is charged twice.
// Every row counts, inactive included (config/README-plan-entitlements.md §5).
// Gates only refuse NEW shops/registers/warehouses; nothing existing is removed.
const Warehouse = require('../models/Warehouse');
const { ForbiddenError } = require('../utils/errors');
const { getPlanConfig, addOnAllowance } = require('../config/erm-plans');

const REGISTERS_PER_SHOP = 2;

function locationAllowance(tenant) {
  const shops = addOnAllowance(tenant, 'extra_shop');
  return { shops, registers: shops * REGISTERS_PER_SHOP, warehouses: addOnAllowance(tenant, 'extra_warehouse') };
}

const idOf = value => String(value?._id ?? value);

/** Pure: split locations into shops and plain warehouses. */
function classifyLocations(warehouses, registerLocationIds) {
  const withRegister = new Set(registerLocationIds.filter(Boolean).map(idOf));
  const shops = new Set();
  const plain = new Set();
  for (const warehouse of warehouses) {
    const id = idOf(warehouse);
    (warehouse.type === 'store' || withRegister.has(id) ? shops : plain).add(id);
  }
  return { shops, plain };
}

/**
 * Pure: the error for a change that would exceed the allowance, or null.
 * change = { add: 'shop' | 'warehouse' } | { register: true, intoPlain: boolean }
 */
function locationLimitError(usage, allowance, change, tenant = {}) {
  const plan = getPlanConfig(tenant.plan);
  const refuse = (addOn, noun, used, limit) => {
    const err = new ForbiddenError(plan.addOnsAllowed
      ? `You have used all ${limit} of your ${noun} slots. Add an extra ${addOn === 'extra_warehouse' ? 'warehouse' : 'shop'} add-on to create another.`
      : `The ${plan.label} plan includes ${limit} ${noun}${limit === 1 ? '' : 's'}. Upgrade to Pro or above to add more.`);
    err.code = 'ADD_ON_LIMIT_REACHED';
    err.details = { addOn, used, allowance: limit, currentPlan: tenant.plan };
    return err;
  };
  if (change.add === 'warehouse' && usage.warehouses >= allowance.warehouses) {
    return refuse('extra_warehouse', 'warehouse', usage.warehouses, allowance.warehouses);
  }
  if ((change.add === 'shop' || change.intoPlain) && usage.shops >= allowance.shops) {
    return refuse('extra_shop', 'shop', usage.shops, allowance.shops);
  }
  if (change.register && usage.registers >= allowance.registers) {
    return refuse('extra_shop', 'POS register', usage.registers, allowance.registers);
  }
  return null;
}

/** Every register row and the location it draws from (Retail = retailWarehouse or the default location). */
async function registerLocations(tenant) {
  const rows = (tenant?.posSettings?.shops || []).map(shop => shop.warehouse);
  let retail = tenant?.posSettings?.retailWarehouse;
  if (!retail) {
    retail = (await Warehouse.findOne({ tenant: tenant._id, isDefault: true }).select('_id').lean())?._id;
  }
  if (!retail) {
    // No default flagged (seen live on two Growth tenants): Retail belongs to the
    // tenant's first location, so it is billed as their shop, not a warehouse.
    retail = (await Warehouse.findOne({ tenant: tenant._id }).sort({ createdAt: 1 }).select('_id').lean())?._id;
  }
  return [retail, ...rows];
}

/** Live usage — never cached (the gates enforce against it). */
async function loadLocationUsage(tenant) {
  const [warehouses, registersAt] = await Promise.all([
    Warehouse.find({ tenant: tenant._id }).select('type').lean(),
    registerLocations(tenant),
  ]);
  const { shops, plain } = classifyLocations(warehouses, registersAt);
  // Retail is always one register (countedShops), even before a location exists.
  return { shops: shops.size, warehouses: plain.size, registers: registersAt.length, plainIds: plain };
}

module.exports = {
  REGISTERS_PER_SHOP, locationAllowance, classifyLocations, locationLimitError,
  registerLocations, loadLocationUsage,
};
