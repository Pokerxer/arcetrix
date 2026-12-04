'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const SubProduct = require('../models/SubProduct');
const warehouseDefaults = require('../services/marketplaceDefaultWarehouse');
const warehouseStock = require('../services/marketplaceWarehouseStock');

test('quotes Woodford from cost and checkout warehouse stock without exposing cost', async (t) => {
  const product = { _id: '507f1f77bcf86cd7994390011' };
  const tenant = { _id: 'tenant', name: 'Wyn City', status: 'approved', subscriptionStatus: 'active',
    warehouseSettings: { marketplaceWarehouses: ['selected-warehouse'] },
    revenueModel: 'markup', markupPercentage: 0 };
  const size = { _id: 'size', tenant: 'tenant', subproduct: 'listing', size: '70cl',
    sku: 'WOODFORD-70CL', costPrice: 6000, sellingPrice: 20000, availableStock: 0 };
  const listing = { _id: 'listing', product, tenant, status: 'active', isPublished: false, visibleInOnlineStore: false, costPrice: 5000,
    sizes: [size, { ...size, _id: 'inactive', status: 'inactive' }, { ...size, _id: 'foreign', tenant: 'foreign' }] };
  const privateId = '507f1f77bcf86cd7994390012';
  const privateListing = { ...listing, _id: 'private-listing', product: { _id: privateId, publicationScope: 'tenant_private' },
    sizes: [{ ...size, _id: 'private-size', subproduct: 'private-listing' }] };
  t.mock.method(SubProduct, 'find', (query) => {
    assert.deepEqual(query.$or[0], { status: 'active' });
    assert.equal(query.$or[1].isPublished, true);
    return { select: () => ({ populate: () => ({ lean: async () => [listing, privateListing] }) }) };
  });
  t.mock.method(warehouseDefaults, 'resolveDefaults', async () => new Map([['tenant', 'default-warehouse']]));
  t.mock.method(warehouseStock, 'scopeOffers', async (offers) => {
    assert.deepEqual(offers.map(offer => offer.tenant.warehouseSettings.marketplaceWarehouses), [['default-warehouse'], ['selected-warehouse']]);
    return offers.map((offer, index) => ({ ...offer, sizes: offer.sizes.map(size => ({ ...size, availableStock: index ? 103 : 0 })) }));
  });
  const { getWhatsappOffers } = require('../services/whatsappCatalogueOffers');
  const rows = await getWhatsappOffers([product._id, privateId]);
  assert.deepEqual(rows.map(row => row.sizes.map(size => size.sizeId)), [['size']]);
  assert.equal(rows[0].sizes[0].availableStock, 103);
  assert.equal(rows[0].tenantName, 'Wyn City');
  assert.ok(rows[0].sizes[0].marketplacePrice >= 6000);
  assert.equal(Object.hasOwn(rows[0].sizes[0], 'costPrice'), false);
});
