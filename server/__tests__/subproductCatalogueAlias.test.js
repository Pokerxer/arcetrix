// server/__tests__/subproductCatalogueAlias.test.js
const skuGenerator = require('../utils/skuGenerator');
skuGenerator.generateSKU = async () => 'TEST-SKU-0001';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Tenant = require('../models/Tenant');
const Brand = require('../models/Brand');
const service = require('../services/subproduct.service');

const oid = () => new mongoose.Types.ObjectId().toString();
const tenantId = oid();
const tenantRoles = { role: 'tenant_owner', _id: oid() };
const SENTINEL = new Error('halt-alias-test');

function baseNewProductArgs() {
  return {
    createNewProduct: true,
    newProductData: { name: 'Henkessy', type: 'spirit' },
    sizes: [],
    sellWithoutSizeVariants: true,
  };
}

// nameResults: queue of values returned by Product.findOne(...).lean() —
// first entry answers the exact-name lookup, second the alias fallback.
async function runGuard(t, nameResults, { flag = false } = {}) {
  const prior = process.env.GENERAL_CATALOG_SCOPE_ENABLED;
  if (flag) process.env.GENERAL_CATALOG_SCOPE_ENABLED = 'true';
  const captured = { findOneQueries: [], createPayloads: [], subPayloads: [] };
  const queue = [...nameResults];
  const queryChain = (value) => ({
    select: () => ({ lean: async () => value }),
    lean: async () => value,
  });
  const fakeProduct = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Renamed Product',
    toObject() { return { _id: this._id, name: this.name }; },
  };
  try {
    t.mock.method(Brand, 'findOne', () => queryChain(null));
    t.mock.method(Product, 'findOne', (query) => {
      captured.findOneQueries.push(JSON.parse(JSON.stringify(query)));
      return queryChain(queue.shift() || null);
    });
    t.mock.method(Product, 'create', (payload) => {
      captured.createPayloads.push(JSON.parse(JSON.stringify(payload)));
      return Promise.resolve(fakeProduct);
    });
    t.mock.method(SubProduct, 'findOne', () => queryChain(null));
    t.mock.method(SubProduct, 'create', (payload) => {
      captured.subPayloads.push(JSON.parse(JSON.stringify(payload)));
      return Promise.reject(SENTINEL);
    });
    t.mock.method(Tenant, 'findById', () => Promise.resolve(null));
    try {
      await service.createSubProductCore(baseNewProductArgs(), tenantId, tenantRoles);
    } catch (error) {
      assert.equal(error, SENTINEL);
    }
  } finally {
    if (prior === undefined) delete process.env.GENERAL_CATALOG_SCOPE_ENABLED;
    else process.env.GENERAL_CATALOG_SCOPE_ENABLED = prior;
  }
  return captured;
}

test('a name captured in nameAliases links to the renamed product', async (t) => {
  const renamedProduct = { _id: new mongoose.Types.ObjectId(), name: 'Hennessy VSOP', status: 'approved' };
  const captured = await runGuard(t, [null, renamedProduct]);
  // Fallback found the product → NO duplicate Product.create call.
  assert.equal(captured.createPayloads.length, 0, 'no duplicate central product');
  assert.equal(captured.subPayloads.length, 1, 'SubProduct links to the renamed product');
  const aliasQuery = captured.findOneQueries[1];
  assert.ok(JSON.stringify(aliasQuery.$and).includes('nameAliases'));
});

test('submittedName matches when no canonical name hit', async (t) => {
  const renamedProduct = { _id: new mongoose.Types.ObjectId(), name: 'Hennessy VSOP', status: 'approved' };
  const captured = await runGuard(t, [null, renamedProduct]);
  const aliasText = JSON.stringify(captured.findOneQueries[1].$and);
  assert.ok(aliasText.includes('submittedName'), aliasText);
});

test('an exact current-name hit short-circuits before the alias lookup', async (t) => {
  const exact = { _id: new mongoose.Types.ObjectId(), name: 'Henkessy', status: 'approved' };
  const captured = await runGuard(t, [exact]);
  assert.equal(captured.findOneQueries.length, 1, 'alias fallback never runs');
  assert.equal(captured.createPayloads.length, 0);
});

test('no match in either step creates the central product (unchanged)', async (t) => {
  const captured = await runGuard(t, [null, null]);
  assert.equal(captured.findOneQueries.length, 2);
  assert.equal(captured.createPayloads.length, 1);
  assert.equal(captured.createPayloads[0].submittedName, 'Henkessy');
});
