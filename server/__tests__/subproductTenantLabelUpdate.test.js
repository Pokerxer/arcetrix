// server/__tests__/subproductTenantLabelUpdate.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const SubProduct = require('../models/SubProduct');
const service = require('../services/subproduct.service');

const oid = () => new mongoose.Types.ObjectId().toString();
const tenantId = oid();
const subId = oid();
const user = { _id: 'user1' };

function mockListing(t, overrides = {}) {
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
