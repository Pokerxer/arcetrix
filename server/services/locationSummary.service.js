// Per-location summary for the Shops & Locations admin pages: which POS
// registers draw stock from each location (incl. the built-in Retail register
// where it resolves) and how many staff hold a warehouse grant there.
// Read-only; reuses the register resolution and grant listing the POS and the
// grant editor already use, so the counts can't drift from enforcement.
const { Types } = require('mongoose');
const Tenant = require('../models/Tenant');
const WarehouseStock = require('../models/WarehouseStock');
const { resolveShopWarehouse } = require('./posLocation.service');
const { listWarehouseAccess } = require('./warehouseAccess');

const idOf = value => String(value?._id ?? value);

async function locationSummary(tenantId) {
  const [tenant, access, stock] = await Promise.all([
    Tenant.findById(tenantId).select('posSettings.shops posSettings.retailWarehouse').lean(),
    listWarehouseAccess(tenantId),
    WarehouseStock.aggregate([
      { $match: { tenant: new Types.ObjectId(String(tenantId)) } },
      { $group: { _id: '$warehouse', units: { $sum: '$currentQuantity' } } },
    ]),
  ]);
  const units = new Map(stock.map(row => [idOf(row._id), row.units]));
  const registers = (tenant?.posSettings?.shops ?? []).filter(shop => shop.active !== false && shop.warehouse)
    .map(shop => ({ shopId: idOf(shop._id), name: shop.name, mode: shop.mode, warehouse: idOf(shop.warehouse) }));
  try {
    const warehouse = await resolveShopWarehouse(tenant, tenantId, 'retail');
    registers.unshift({ shopId: 'retail', name: 'Retail', mode: 'retail', warehouse: idOf(warehouse) });
  } catch { /* no usable retail location: the built-in register is not offered */ }

  const people = new Set(access.people.map(person => idOf(person._id)));
  const staff = new Map();
  for (const grant of access.grants) {
    const ids = grant.subjectType === 'user' ? [grant.subject] : grant.members;
    const set = staff.get(idOf(grant.warehouse)) ?? new Set();
    for (const person of ids) if (people.has(idOf(person))) set.add(idOf(person));
    staff.set(idOf(grant.warehouse), set);
  }

  return access.warehouses.map(({ _id }) => ({
    warehouse: idOf(_id),
    registers: registers.filter(r => r.warehouse === idOf(_id)).map(({ warehouse, ...rest }) => rest),
    staffCount: staff.get(idOf(_id))?.size ?? 0,
    units: units.get(idOf(_id)) ?? 0,
  }));
}

module.exports = { locationSummary };
