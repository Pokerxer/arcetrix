'use strict';

const { resolveDefaults } = require('./marketplaceDefaultWarehouse');
const { selection, scopeOffers } = require('./marketplaceWarehouseStock');
const { id } = require('./salesReservations/quantities');
const { ConflictError } = require('../utils/errors');

const keyFor = (tenant, listing, size) => [tenant, listing, size].map(id).join(':');

async function whatsappWarehouseStock(offers, session = null) {
  const tenants = new Map(offers.map(offer => [id(offer.tenant), offer.tenant]));
  const defaults = await resolveDefaults([...tenants.values()], session);
  const candidates = offers.flatMap(offer => {
    const warehouseIds = [...new Set([defaults.get(id(offer.tenant)), ...selection(offer.tenant)].filter(Boolean).map(id))];
    return warehouseIds.map(warehouse => ({
      ...offer, tenant: { ...offer.tenant, _id: offer.tenant._id, warehouseSettings: { marketplaceWarehouses: [warehouse] } },
    }));
  });
  const bySize = new Map();
  for (const offer of await scopeOffers(candidates, session)) {
    for (const size of offer.sizes) {
      const key = keyFor(offer.tenant, offer, size);
      if (!bySize.has(key)) bySize.set(key, []);
      bySize.get(key).push({ warehouse: selection(offer.tenant)[0], stock: size.availableStock });
    }
  }
  return (tenant, listing, size) => bySize.get(keyFor(tenant, listing, size)) || [];
}

const maxWhatsappStock = locations => Math.max(0, ...locations.map(location => location.stock));

async function assignWhatsappWarehouses(items, tenants, session) {
  const tenantById = new Map(tenants.map(tenant => [id(tenant), tenant]));
  const totals = new Map();
  for (const item of items) {
    if (!item.size) throw new ConflictError('Select a stock variant for this WhatsApp order');
    const key = keyFor(item.tenant, item.subproduct, item.size);
    const current = totals.get(key);
    if (current) current.quantity += item.quantity;
    else totals.set(key, { ...item });
  }
  const locationsFor = await whatsappWarehouseStock([...totals.values()].map(item => ({
    _id: item.subproduct, tenant: tenantById.get(id(item.tenant)) || { _id: item.tenant }, sizes: [{ _id: item.size }],
  })), session);
  const assignments = new Map();
  for (const [key, item] of totals) {
    const choice = locationsFor(item.tenant, item.subproduct, item.size).find(location => location.stock >= item.quantity);
    if (!choice) throw new ConflictError('Insufficient stock for a WhatsApp order line at any eligible warehouse');
    assignments.set(key, choice.warehouse);
  }
  return items.map(item => ({ ...item, warehouse: assignments.get(keyFor(item.tenant, item.subproduct, item.size)) }));
}

module.exports = { whatsappWarehouseStock, maxWhatsappStock, assignWhatsappWarehouses };
