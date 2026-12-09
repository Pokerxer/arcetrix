'use strict';
// Regression: on the tenant sub-product page, colour swatches and variant
// options looked unsaved — the detail read never selected colorHexCode, and an
// emptied colour/swatch was dropped instead of clearing the stored value.
const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const Size = require('../models/Size');
const SubProduct = require('../models/SubProduct');
const Product = require('../models/Product');
const Tenant = require('../models/Tenant');
const service = require('../services/subproduct.service');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');

test('colour swatch + option persist, reload and clear through updateSubProduct', { skip: !uri }, async (t) => {
  await connectVenueMongo(t, 'color_swatch_persist');
  const tenant = new mongoose.Types.ObjectId();
  await Tenant.collection.insertOne({ _id: tenant, status: 'approved', subscriptionStatus: 'active' });
  await Size.createIndexes();
  const product = new mongoose.Types.ObjectId();
  await Product.collection.insertOne({ _id: product, name: 'Tee', status: 'approved', type: 'apparel' });
  const listing = await SubProduct.create({
    product, tenant, status: 'active', sku: 'TEE-SWATCH', costPrice: 100, baseSellingPrice: 150,
    isPublished: false, visibleInOnlineStore: false,
  });
  const id = String(listing._id);
  const tenantId = String(tenant);
  const row = (extra) => ({ size: 'm', costPrice: 100, basePrice: 150, ...extra });

  await service.updateSubProduct(id, { sizes: [
    row({ colorName: 'Red', colorHexCode: '#c81e1e', optionName: 'Slim fit' }),
    row({ colorName: 'Blue', colorHexCode: '#1E5AC8' }),
  ] }, tenantId);
  let detail = await service.getSubProduct(id, tenantId);
  const red = detail.sizes.find(s => s.colorName === 'Red');
  const blue = detail.sizes.find(s => s.colorName === 'Blue');
  assert.equal(red.colorHexCode, '#C81E1E', 'swatch is returned by the detail read');
  assert.equal(red.optionName, 'Slim fit');
  assert.equal(blue.colorHexCode, '#1E5AC8');

  // Edit: recolour Red → Navy and clear Blue's swatch and name.
  await service.updateSubProduct(id, { sizes: [
    row({ _id: String(red._id), colorName: 'Navy', colorHexCode: '#1F2A44', optionName: 'Slim fit' }),
    row({ _id: String(blue._id), colorName: '', colorHexCode: null }),
  ] }, tenantId);
  detail = await service.getSubProduct(id, tenantId);
  const navy = detail.sizes.find(s => String(s._id) === String(red._id));
  const cleared = detail.sizes.find(s => String(s._id) === String(blue._id));
  assert.equal(navy.colorName, 'Navy');
  assert.equal(navy.colorHexCode, '#1F2A44');
  assert.equal(cleared.colorName, '');
  assert.ok(!cleared.colorHexCode, 'emptied swatch is cleared');

  await assert.rejects(
    service.updateSubProduct(id, { sizes: [row({ _id: String(red._id), colorName: 'Navy', colorHexCode: '#12' })] }, tenantId),
    /colour code/i
  );
});
