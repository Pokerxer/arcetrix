'use strict';

const Warehouse = require('../models/Warehouse');
const { id } = require('./storefrontPricing');
const { selection } = require('./marketplaceWarehouseStock');

const defaultWarehouseField = 'warehouseSettings.defaultWarehouse';

async function resolveDefaults(tenants, session = null) {
  if (!tenants.length) return new Map();
  const configured = tenants.flatMap(tenant => {
    const warehouse = tenant.warehouseSettings?.defaultWarehouse;
    return warehouse ? [warehouse] : [];
  });
  const rows = await Warehouse.find({
    tenant: { $in: tenants.map(tenant => tenant._id) },
    isActive: true,
    $or: [{ _id: { $in: configured } }, { isDefault: true }],
  }).select('_id tenant isDefault').sort('_id').session(session).lean();

  const defaults = new Map();
  for (const tenant of tenants) {
    const configuredId = id(tenant.warehouseSettings?.defaultWarehouse);
    const warehouse = rows.find(row => id(row.tenant) === id(tenant) &&
      (configuredId ? id(row) === configuredId : row.isDefault === true));
    if (warehouse) defaults.set(id(tenant), warehouse._id);
  }
  return defaults;
}

/**
 * Checkout uses the explicit active default, or in Automatic mode the active
 * default-flagged warehouse followed by the first active selected location.
 */
async function resolveCheckoutDefault(tenant, session = null) {
  const [configured] = (await resolveDefaults([tenant], session)).values();
  if (configured) return configured;
  return resolveSelectedCheckoutWarehouse(tenant, session);
}

async function resolveSelectedCheckoutWarehouse(tenant, session = null) {
  // An invalid explicit choice needs correction. Automatic fallback is for
  // tenants who have never configured a default or cleared their selection.
  if (tenant.warehouseSettings?.defaultWarehouse) return null;
  const selected = selection(tenant);
  if (!selected.length) return null;
  const row = await Warehouse.findOne({
    _id: { $in: selected },
    tenant: tenant._id,
    isActive: true,
  }).select('_id').sort('_id').session(session).lean();
  return row?._id ?? null;
}

module.exports = { resolveDefaults, resolveCheckoutDefault, resolveSelectedCheckoutWarehouse, defaultWarehouseField };
