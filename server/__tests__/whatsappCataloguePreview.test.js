'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const { validateCatalogueItems } = require('../controllers/whatsappOrder.controller');

test('the WhatsApp preview keeps selected-warehouse stock when the default has none', async t => {
  const [tenant, listingId, sizeId, defaultWarehouse, selected] = Array.from({ length: 5 }, () => new Types.ObjectId());
  const listing = {
    _id: listingId, product: { status: 'approved' }, isPublished: false, visibleInOnlineStore: false, status: 'active',
    tenant: { _id: tenant, status: 'approved', subscriptionStatus: 'active', revenueModel: 'markup',
      warehouseSettings: { defaultWarehouse, marketplaceWarehouses: [selected] } },
  };
  t.mock.method(SubProduct, 'findOne', () => ({ populate: () => ({ populate: async () => listing }) }));
  t.mock.method(Size, 'findOne', async () => new Size({
    _id: sizeId, tenant, subproduct: listingId, costPrice: 6000, sellingPrice: 10000, availableStock: 0,
  }));
  t.mock.method(Warehouse, 'find', () => {
    const query = { select: () => query, sort: () => query, session: () => query,
      lean: async () => [{ _id: defaultWarehouse, tenant }] };
    return query;
  });
  t.mock.method(WarehouseStock, 'aggregate', async () => [{
    tenant, warehouse: selected, subProduct: listingId, size: sizeId, stock: 7,
  }]);
  let result;
  await validateCatalogueItems({ body: { items: [{ subProductId: String(listingId), sizeId: String(sizeId), quantity: 2 }] } }, {
    status() { return this; }, json(response) { result = response.data.items[0]; },
  }, error => { throw error; });
  assert.equal(result.available, true);
  assert.equal(result.maxQuantity, 7);
  assert.ok(result.currentPrice > 0);
});
