const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

test('listing detail edits accept only tenant description and search metadata', () => {
  const { listingChanges } = require('../services/listingDetailsAccess');
  assert.deepEqual(listingChanges({ shortDescriptionOverride: ' New ', metaTitle: '' }), {
    shortDescriptionOverride: 'New', metaTitle: '',
  });
  for (const patch of [{ totalStock: 4 }, { sizes: [{ stock: 10 }] }, { product: 'id' }, { costPrice: 300 }, { $set: {} }]) {
    assert.throws(() => listingChanges(patch), { statusCode: 400 });
  }
});

test('listing totals have no stored-stock fallback and use explicitly allowed warehouse rows only', () => {
  const { listingQuantities } = require('../services/listingDetailsAccess');
  const rows = [
    { subProduct: 'listing', warehouse: 'granted', currentQuantity: 7, reservedQuantity: 2 },
    { subProduct: 'listing', warehouse: 'denied', currentQuantity: 93, reservedQuantity: 0 },
  ];
  assert.deepEqual(listingQuantities(rows, []).get('listing'), undefined);
  assert.deepEqual(listingQuantities(rows, ['granted']).get('listing'), [
    { warehouse: 'granted', onHand: 7, available: 5 },
  ]);
});

test('listing editor writes are tenant-scoped and read-only staff cannot edit', async (t) => {
  const { updateListingDetails } = require('../services/listingDetailsAccess');
  const SubProduct = require('../models/SubProduct');
  const tenant = new mongoose.Types.ObjectId();
  const listing = new mongoose.Types.ObjectId();
  const update = t.mock.method(SubProduct, 'updateOne', async (filter, patch) => {
    assert.deepEqual(filter, { _id: listing, tenant, status: { $ne: 'archived' } });
    assert.deepEqual(patch, { $set: { descriptionOverride: 'Beverage listing' } });
    return { matchedCount: 1 };
  });
  const reader = { role: 'tenant_staff', customPermissions: ['subproducts:read'] };
  const editor = { role: 'tenant_staff', customPermissions: ['subproducts:write'] };
  const patch = { descriptionOverride: 'Beverage listing' };
  await assert.rejects(updateListingDetails(reader, tenant, listing, patch), { statusCode: 403 });
  await assert.rejects(updateListingDetails(editor, tenant, listing, { ...patch, totalStock: 99 }), { statusCode: 400 });
  assert.deepEqual(await updateListingDetails(editor, tenant, listing, patch), ['descriptionOverride']);
  assert.equal(update.mock.callCount(), 1);
});

test('listing responses omit quantities without access and read only the allowed warehouse', async (t) => {
  const { getListingDetails } = require('../services/listingDetailsAccess');
  const SubProduct = require('../models/SubProduct');
  const Warehouse = require('../models/Warehouse');
  const WarehouseStock = require('../models/WarehouseStock');
  const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
  const tenant = new mongoose.Types.ObjectId();
  const warehouse = new mongoose.Types.ObjectId();
  const listing = new mongoose.Types.ObjectId();
  const otherWarehouse = new mongoose.Types.ObjectId();
  const user = { _id: new mongoose.Types.ObjectId(), tenant, role: 'tenant_staff', customPermissions: ['subproducts:write'] };
  const listings = [{ _id: listing, sku: 'LISTING' }];
  const query = { select() { return this; }, populate() { return this; }, sort() { return this; },
    skip() { return this; }, limit() { return this; }, async lean() { return listings; } };
  t.mock.method(SubProduct, 'find', filter => {
    assert.equal(filter.tenant, tenant);
    return query;
  });
  t.mock.method(SubProduct, 'countDocuments', async () => 1);
  let granted = false;
  t.mock.method(WarehouseAccessGrant, 'find', filter => {
    assert.equal(String(filter.tenant), String(tenant));
    return { lean: async () => granted ? [{ subjectType: 'user', subject: user._id, actions: ['stock:view'], warehouse }] : [] };
  });
  t.mock.method(Warehouse, 'find', () => ({
    select: () => ({ sort: () => ({ lean: async () => [{ _id: warehouse, name: 'Assigned warehouse' }] }) }),
  }));
  const stockRead = t.mock.method(WarehouseStock, 'find', filter => {
    assert.deepEqual(filter, { tenant, warehouse: { $in: [String(warehouse)] }, subProduct: { $in: [listing] } });
    return { select: () => ({ lean: async () => [
      { warehouse, subProduct: listing, currentQuantity: 10, reservedQuantity: 2 },
      { warehouse: otherWarehouse, subProduct: listing, currentQuantity: 99 },
    ] }) };
  });
  const withoutAccess = await getListingDetails(user, tenant, {});
  assert.equal(Object.hasOwn(withoutAccess.listings[0], 'quantities'), false);
  assert.equal(stockRead.mock.callCount(), 0);
  granted = true;
  const withAccess = await getListingDetails(user, tenant, {});
  assert.deepEqual(withAccess.listings[0].quantities, [
    { warehouseId: warehouse, warehouse: 'Assigned warehouse', onHand: 10, available: 8 },
  ]);
});
