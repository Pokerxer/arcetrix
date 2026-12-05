'use strict';

// Separate file: whatsappWarehouseStock destructures its imports at load, so
// mocks from another test in the same process would leak into this one.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const SubProduct = require('../models/SubProduct');
const warehouseDefaults = require('../services/marketplaceDefaultWarehouse');
const warehouseStock = require('../services/marketplaceWarehouseStock');

test('keeps priced out-of-stock sizes with availableStock 0 so staff can quote them', async (t) => {
  const product = { _id: '507f1f77bcf86cd7994390021' };
  const tenant = { _id: 'tenant', name: 'Wyn City', status: 'approved', subscriptionStatus: 'active',
    warehouseSettings: { marketplaceWarehouses: ['selected-warehouse'] }, revenueModel: 'markup', markupPercentage: 0 };
  const size = { _id: 'empty-size', tenant: 'tenant', subproduct: 'listing', size: '70cl', costPrice: 6000, sellingPrice: 20000 };
  const listing = { _id: 'listing', product, tenant, status: 'active', costPrice: 5000, sizes: [size] };
  t.mock.method(SubProduct, 'find', () => ({ select: () => ({ populate: () => ({ lean: async () => [listing] }) }) }));
  t.mock.method(warehouseDefaults, 'resolveDefaults', async () => new Map([['tenant', 'default-warehouse']]));
  t.mock.method(warehouseStock, 'scopeOffers', async (offers) =>
    offers.map(offer => ({ ...offer, sizes: offer.sizes.map(s => ({ ...s, availableStock: 0 })) })));
  const { getWhatsappOffers } = require('../services/whatsappCatalogueOffers');
  const rows = await getWhatsappOffers([product._id]);
  assert.deepEqual(rows.map(row => row.sizes.map(s => [s.sizeId, s.availableStock])), [[['empty-size', 0]]]);
  assert.ok(rows[0].sizes[0].marketplacePrice > 0);
});
