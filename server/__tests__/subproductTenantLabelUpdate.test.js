// server/__tests__/subproductTenantLabelUpdate.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const SubProduct = require('../models/SubProduct');
const Product = require('../models/Product');
const { ValidationError } = require('../utils/errors');
const service = require('../services/subproduct.service');

const oid = () => new mongoose.Types.ObjectId().toString();
const tenantId = oid();
const subId = oid();
const user = { _id: 'user1' };

function mockListing(t, overrides = {}, productNames = null) {
  const doc = {
    _id: subId,
    tenant: tenantId,
    product: oid(),
    warehouse: null,
    totalStock: 0,
    lowStockThreshold: 10,
    metadata: {},
    save: async function () { this.__saved = true; },
    ...overrides,
  };
  t.mock.method(SubProduct, 'findOne', (query) => Promise.resolve(
    String(query._id) === subId && String(query.tenant) === tenantId ? doc : null
  ));
  // The service refetches populated data after saving. Keep that DB boundary
  // inert while assertions inspect the document actually saved by the service.
  const populated = { populate() { return this; }, lean: async () => doc };
  t.mock.method(SubProduct, 'findById', () => populated);
  // Name-match score (2026-12-07) reads the product's names. Default: a
  // product named like the labels these tests write, so they score 100.
  const product = productNames || { name: 'My Gin', nameAliases: [], submittedName: null, brand: null };
  const q = { select() { return this; }, populate() { return this; }, lean: async () => product };
  t.mock.method(Product, 'findById', () => q);
  return doc;
}

test('tenant sets their listing label', async (t) => {
  const doc = mockListing(t);
  await service.updateSubProduct(subId, { tenantLabel: '  My Gin  ' }, tenantId, user);
  assert.equal(doc.tenantLabel, 'My Gin');
  assert.equal(doc.__saved, true);
});

test('explicit null clears the label ("Use platform name" switch)', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await service.updateSubProduct(subId, { tenantLabel: null }, tenantId, user);
  assert.equal(doc.tenantLabel, null);
});

test('empty string clears the label too', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await service.updateSubProduct(subId, { tenantLabel: '   ' }, tenantId, user);
  assert.equal(doc.tenantLabel, null);
});

test('absent field leaves the label untouched', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  // Inert update — pricing fields (costPrice etc.) would trigger real
  // Tenant/Product lookups this test does not mock.
  await service.updateSubProduct(subId, { tenantNotes: 'keep' }, tenantId, user);
  assert.equal(doc.tenantLabel, 'My Gin');
});

test('another tenant cannot relabel the listing', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await assert.rejects(
    () => service.updateSubProduct(subId, { tenantLabel: 'Hijack' }, oid(), user),
    /not found in your catalog/i
  );
  assert.equal(doc.tenantLabel, 'My Gin');
});

test('rejects labels exceeding 200 characters without saving', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await assert.rejects(
    () => service.updateSubProduct(subId, { tenantLabel: 'x'.repeat(201) }, tenantId, user),
    /Listing label cannot exceed 200 characters/
  );
  assert.equal(doc.tenantLabel, 'My Gin');
  assert.equal(doc.__saved, undefined);
});

// ── Relink guard (2026-12-07): a label belongs to the product it was written for.
test('writing a new label records the current product', async (t) => {
  const doc = mockListing(t);
  await service.updateSubProduct(subId, { tenantLabel: 'My Gin' }, tenantId, user);
  assert.equal(String(doc.tenantLabelProduct), String(doc.product));
});

test('re-saving an unchanged label does NOT re-confirm it for a new product', async (t) => {
  const oldProduct = oid();
  const doc = mockListing(t, { tenantLabel: 'My Gin', tenantLabelProduct: oldProduct });
  await service.updateSubProduct(subId, { tenantLabel: 'My Gin' }, tenantId, user);
  assert.equal(String(doc.tenantLabelProduct), oldProduct);
});

test('tenantLabelKeep re-confirms a label for the current product', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin', tenantLabelProduct: oid() });
  await service.updateSubProduct(subId, { tenantLabel: 'My Gin', tenantLabelKeep: true }, tenantId, user);
  assert.equal(String(doc.tenantLabelProduct), String(doc.product));
  assert.equal(doc.tenantLabel, 'My Gin');
});

test('clearing the label clears the product it was written for', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin', tenantLabelProduct: oid() });
  await service.updateSubProduct(subId, { tenantLabel: null }, tenantId, user);
  assert.equal(doc.tenantLabelProduct, null);
});

// ── Name-match score (2026-12-07): renames under 40% are rejected.
const HENNESSY = { name: 'Hennessy VSOP 70cl', nameAliases: ['Henesy VSOP'], submittedName: 'Henkessy', brand: { name: 'Hennessy' } };

test('a rename close to the product name is accepted', async (t) => {
  const doc = mockListing(t, {}, HENNESSY);
  await service.updateSubProduct(subId, { tenantLabel: 'Hennesy VSOP' }, tenantId, user);
  assert.equal(doc.tenantLabel, 'Hennesy VSOP');
});

test('a rename unrelated to the product is rejected with its score', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'Henkessy' }, HENNESSY);
  await assert.rejects(
    () => service.updateSubProduct(subId, { tenantLabel: 'Jameson' }, tenantId, user),
    (err) => err instanceof ValidationError && /does not match/.test(err.message) && /0% match/.test(err.message) && /40% match/.test(err.message)
  );
  assert.equal(doc.tenantLabel, 'Henkessy');
  assert.equal(doc.__saved, undefined);
});

test('re-saving an unchanged label is not scored', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'Jameson', tenantLabelProduct: subId }, HENNESSY);
  await service.updateSubProduct(subId, { tenantLabel: 'Jameson' }, tenantId, user);
  assert.equal(doc.tenantLabel, 'Jameson');
});

test('Keep my name on a stale unrelated label is rejected', async (t) => {
  const old = oid();
  const doc = mockListing(t, { tenantLabel: 'Jameson', tenantLabelProduct: old }, HENNESSY);
  await assert.rejects(
    () => service.updateSubProduct(subId, { tenantLabel: 'Jameson', tenantLabelKeep: true }, tenantId, user),
    /0% match/
  );
  assert.equal(String(doc.tenantLabelProduct), old);
});

test('clearing an unrelated label is never scored', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'Jameson' }, HENNESSY);
  await service.updateSubProduct(subId, { tenantLabel: null }, tenantId, user);
  assert.equal(doc.tenantLabel, null);
});
