'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

test('checkout reserves the whole line at the tenant default, even outside the marketplace selection', async t => {
  const Tenant = require('../models/Tenant');
  const Warehouse = require('../models/Warehouse');
  const stock = require('../services/storefrontLocationStock');
  const { createMappedOrder } = require('../services/storefrontLocationOrders');
  const [tenant, defaultWarehouse, selected, subproduct, size, product] =
    Array.from({ length: 6 }, () => new mongoose.Types.ObjectId());
  const session = {};
  t.mock.method(Tenant, 'find', () => ({
    select: () => ({ session: () => ({ lean: async () => [{
      _id: tenant, warehouseSettings: { defaultWarehouse, marketplaceWarehouses: [selected] },
    }] }) }),
  }));
  t.mock.method(Warehouse, 'find', filter => {
    assert.deepEqual(filter.tenant.$in.map(String), [String(tenant)]);
    assert.equal(filter.isActive, true);
    return { select: () => ({ sort: () => ({ session: () => ({
      lean: async () => [{ _id: defaultWarehouse, tenant }],
    }) }) }) };
  });
  const stop = new Error('reservation observed');
  t.mock.method(stock, 'reserve', async (items, _order, reservationSession, options) => {
    assert.deepEqual(items.map(item => [String(item.warehouse), item.quantity]), [[String(defaultWarehouse), 3]]);
    assert.equal(reservationSession, session);
    assert.equal(options.allowUnbatched, true);
    throw stop;
  });
  await assert.rejects(createMappedOrder({ items: [{ tenant, warehouse: selected, subproduct, size, product, quantity: 3 }] },
    [{ _id: tenant }], { session }), error => error === stop);
});

test('an inactive or foreign configured default never falls back to an active warehouse marked default', async t => {
  const Warehouse = require('../models/Warehouse');
  const { resolveDefaults } = require('../services/marketplaceDefaultWarehouse');
  const [tenant, configured, other, legacyTenant, legacy, foreign] =
    Array.from({ length: 6 }, () => new mongoose.Types.ObjectId());
  t.mock.method(Warehouse, 'find', () => {
    const query = {
      select: () => query, sort: () => query, session: () => query,
      lean: async () => [
        { _id: configured, tenant: foreign, isDefault: true },
        { _id: other, tenant, isDefault: true },
        { _id: legacy, tenant: legacyTenant, isDefault: true },
      ],
    };
    return query;
  });
  const defaults = await resolveDefaults([
    { _id: tenant, warehouseSettings: { defaultWarehouse: configured } },
    { _id: legacyTenant },
  ]);
  assert.equal(defaults.has(String(tenant)), false);
  assert.equal(defaults.get(String(legacyTenant)), legacy);
});

test('required default warehouse checkout fails before falling back to another location', async t => {
  const Tenant = require('../models/Tenant');
  const Warehouse = require('../models/Warehouse');
  const Channel = require('../models/StorefrontChannel');
  const { createMappedOrder } = require('../services/storefrontLocationOrders');
  const tenant = new mongoose.Types.ObjectId();
  t.mock.method(Tenant, 'find', () => ({
    select: () => ({ session: () => ({ lean: async () => [{ _id: tenant, storefrontIntegrationEnabled: true }] }) }),
  }));
  t.mock.method(Warehouse, 'find', () => {
    const query = { select: () => query, sort: () => query, session: () => query, lean: async () => [] };
    return query;
  });
  t.mock.method(Channel, 'find', () => assert.fail('Checkout cannot fall back to an integration warehouse'));
  await assert.rejects(createMappedOrder({ items: [{ tenant }] }, [], { session: {}, requireDefaultWarehouse: true }),
    /active default warehouse/i);
});

test('automatic warehouse selection uses the same active tenant location in cart and reservation', async t => {
  const Tenant = require('../models/Tenant');
  const Warehouse = require('../models/Warehouse');
  const stock = require('../services/storefrontLocationStock');
  const { resolveCheckoutDefault } = require('../services/marketplaceDefaultWarehouse');
  const { createMappedOrder } = require('../services/storefrontLocationOrders');
  const [tenant, selected, inactiveSetting, subproduct, size, product] = Array.from({ length: 6 }, () => new mongoose.Types.ObjectId());
  const tenantDoc = { _id: tenant, warehouseSettings: { marketplaceWarehouses: [selected] } };
  t.mock.method(Tenant, 'find', () => ({ select: () => ({ session: () => ({ lean: async () => [tenantDoc] }) }) }));
  const query = row => ({ select() { return this; }, sort() { return this; }, session() { return this; }, lean: async () => row });
  t.mock.method(Warehouse, 'find', () => query([]));
  const lookup = t.mock.method(Warehouse, 'findOne', filter => {
    assert.deepEqual(filter, { _id: { $in: [selected] }, tenant, isActive: true });
    return query({ _id: selected });
  });
  assert.equal(await resolveCheckoutDefault(tenantDoc), selected);
  assert.equal(await resolveCheckoutDefault({ ...tenantDoc, warehouseSettings: { ...tenantDoc.warehouseSettings, defaultWarehouse: inactiveSetting } }), null);
  assert.equal(lookup.mock.callCount(), 1);
  const stop = new Error('reservation observed');
  t.mock.method(stock, 'reserve', async items => {
    assert.equal(String(items[0].warehouse), String(selected));
    throw stop;
  });
  await assert.rejects(createMappedOrder({ items: [{ tenant, subproduct, size, product, quantity: 1 }] }, [], {
    session: {}, requireDefaultWarehouse: true,
  }), error => error === stop);
});

test('WhatsApp reserves a line from one stocked marketplace warehouse when the default cannot fill it', async t => {
  const Tenant = require('../models/Tenant');
  const Warehouse = require('../models/Warehouse');
  const WarehouseStock = require('../models/WarehouseStock');
  const stock = require('../services/storefrontLocationStock');
  const { createMappedOrder } = require('../services/storefrontLocationOrders');
  const [tenant, defaultWarehouse, selected, other, subproduct, size, product] =
    Array.from({ length: 7 }, () => new mongoose.Types.ObjectId());
  const session = {};
  t.mock.method(Tenant, 'find', () => ({ select: () => ({ session: () => ({ lean: async () => [{
    _id: tenant, warehouseSettings: { defaultWarehouse, marketplaceWarehouses: [selected, other] },
  }] }) }) }));
  t.mock.method(Warehouse, 'find', () => {
    const query = { select: () => query, sort: () => query, session: () => query, lean: async () => [{ _id: defaultWarehouse, tenant }] };
    return query;
  });
  t.mock.method(WarehouseStock, 'aggregate', pipeline => {
    assert.deepEqual(pipeline[0].$match.$or.map(key => key.warehouse.$in.map(String)), [[defaultWarehouse], [selected], [other]].map(ids => ids.map(String)));
    return { session: readSession => {
      assert.equal(readSession, session);
      return [[defaultWarehouse, 1], [selected, 4], [other, 2]].map(([warehouse, stock]) => ({ tenant, warehouse, subProduct: subproduct, size, stock }));
    } };
  });
  const stop = new Error('reservation observed');
  let expected = selected;
  const reserve = t.mock.method(stock, 'reserve', async (items, _order, reservationSession) => {
    assert.ok(items.every(item => String(item.warehouse) === String(expected)));
    assert.equal(reservationSession, session);
    throw stop;
  });
  const line = { tenant, warehouse: other, subproduct, size, product };
  const create = quantities => createMappedOrder({ items: quantities.map(quantity => ({ ...line, quantity })) }, [], { session, whatsappWarehouseFallback: true });
  await assert.rejects(create([1, 2]), error => error === stop);
  await assert.rejects(create([5]), /insufficient stock/i);
  expected = defaultWarehouse;
  await assert.rejects(create([1]), error => error === stop);
  assert.equal(reserve.mock.callCount(), 2);
});
