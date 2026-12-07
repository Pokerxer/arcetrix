//
// Creation provenance (spec 2026-11-17): when a tenant submits a listing with
// no matching central product, the exact string they typed must survive on
// BOTH records — Product.submittedName (provenance for review + notifications)
// and SubProduct.tenantLabel (the name the tenant keeps seeing).
//
// Load-order note: subproduct.service.js destructures generateSKU from
// ../utils/skuGenerator at require time, so the patch must precede the
// service require. node:test runs this file in its own process — no leak.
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
const SENTINEL = new Error('halt-tenant-label-test');

const priorFlagValue = process.env.GENERAL_CATALOG_SCOPE_ENABLED;

function baseNewProductArgs() {
  return {
    createNewProduct: true,
    newProductData: { name: 'Adaeze Palm Wine', type: 'wine' },
    sizes: [],
    sellWithoutSizeVariants: true,
  };
}

// Drives createSubProductCore to the SubProduct.create step and halts there,
// capturing both payloads. Product.create resolves (no real DB); SubProduct
// models are object mocks; Tenant.findById returns null (default pricing).
async function capturePayloads(t, { flag = false } = {}) {
  if (flag) process.env.GENERAL_CATALOG_SCOPE_ENABLED = 'true';
  const captured = { productPayloads: [], subPayloads: [], thrown: null };
  const queryChain = (reject) => ({
    select: () => ({ lean: async () => reject || null }),
    lean: async () => reject || null,
  });
  const fakeProduct = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Adaeze Palm Wine',
    toObject() {
      return { _id: this._id, name: this.name };
    },
  };
  try {
    t.mock.method(Brand, 'findOne', () => queryChain(null));
    t.mock.method(Product, 'findOne', (query) => {
      captured.productPayloads.push({ __query: JSON.parse(JSON.stringify(query)) });
      return queryChain(null);
    });
    t.mock.method(Product, 'create', (payload) => {
      captured.productPayloads.push(JSON.parse(JSON.stringify(payload)));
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
      captured.thrown = error;
    }
  } finally {
    if (priorFlagValue === undefined) delete process.env.GENERAL_CATALOG_SCOPE_ENABLED;
    else process.env.GENERAL_CATALOG_SCOPE_ENABLED = priorFlagValue;
  }
  return captured;
}

test('creation stores the typed name as submittedName on the Product', async (t) => {
  const captured = await capturePayloads(t);
  assert.equal(captured.thrown, SENTINEL);
  // The findOne mock also records query objects into productPayloads — match
  // on submittedName (queries never carry it) to select the create payload.
  const productPayload = captured.productPayloads.find((p) => p.submittedName);
  assert.ok(productPayload, 'Product.create payload captured');
  assert.equal(productPayload.submittedName, 'Adaeze Palm Wine');
  assert.equal(productPayload.name, 'Adaeze Palm Wine');
});

test('creation stores the typed name as tenantLabel on the SubProduct', async (t) => {
  const captured = await capturePayloads(t);
  assert.equal(captured.thrown, SENTINEL);
  const subPayload = captured.subPayloads[0];
  assert.equal(subPayload.tenantLabel, 'Adaeze Palm Wine');
  assert.equal(String(subPayload.tenant), tenantId);
});

test('creation records which product the tenant label was written for', async (t) => {
  const captured = await capturePayloads(t);
  assert.equal(captured.thrown, SENTINEL);
  const subPayload = captured.subPayloads[0];
  assert.ok(subPayload.tenantLabelProduct, 'tenantLabelProduct set');
  assert.equal(String(subPayload.tenantLabelProduct), String(subPayload.product));
});
