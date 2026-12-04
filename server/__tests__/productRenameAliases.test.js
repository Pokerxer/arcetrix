// server/__tests__/productRenameAliases.test.js
// Load-order note: product.service.js destructures generateEmbedding from
// ../utils/embeddings at require time — patch before requiring the service.
const embeddings = require('../utils/embeddings');
embeddings.generateEmbedding = async () => [0.1, 0.2];

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const productService = require('../services/product.service');

const id = new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
const actor = { _id: 'admin1', role: 'super_admin' };

function fakeDoc(overrides = {}) {
  const saved = [];
  return {
    _id: id,
    name: 'Old Name',
    slug: 'old-name',
    status: 'pending',
    flavorProfile: [],
    tastingNotes: {},
    servingSuggestions: {},
    tags: [],
    brand: null,
    category: null,
    subCategory: null,
    isAlcoholic: true,
    // Real Product.findById returns a Mongoose doc; array schema fields
    // (nameAliases) initialize to [] there — model that on the fake too.
    nameAliases: [],
    save: async function () {
      saved.push({ name: this.name, slug: this.slug, aliases: [...(this.nameAliases || [])] });
    },
    ...overrides,
    __saved: saved,
  };
}

function stubLookups(t, doc) {
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    // STEP 21 refetch chains .populate(...).populate(...).populate(...).populate(...).lean()
    const chainable = { lean: async () => ({ ...doc }) };
    chainable.populate = () => chainable;
    return chainable;
  });
  t.mock.method(Product, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(SubProduct, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
}

test('rename captures the previous name into nameAliases and regenerates the slug', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'New Name' }, actor);
  assert.equal(doc.name, 'New Name');
  assert.notEqual(doc.slug, 'old-name', 'slug regenerated on rename');
  assert.deepEqual(doc.nameAliases, ['Old Name']);
  assert.deepEqual(doc.__saved, [{ name: 'New Name', slug: doc.slug, aliases: ['Old Name'] }]);
});

test('rename-back removes the alias matching the new current name', async (t) => {
  const doc = fakeDoc({ name: 'Brand B', slug: 'brand-b', nameAliases: ['Old Name', 'Brand B'] });
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'Old Name' }, actor);
  assert.equal(doc.name, 'Old Name');
  assert.deepEqual(doc.nameAliases, ['Brand B']);
});

test('same-name update performs no alias capture', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'Old Name' }, actor);
  assert.deepEqual(doc.nameAliases, []);
});

// Task 6: bulk renames must take the shared rename path (alias capture +
// slug regeneration), not raw assignment. The plan snippet's separate
// `productServiceBulk` require is redundant — node caches modules, so it is
// the identical object as `productService` required above.
test('bulkUpdateProducts routes name changes through the rename path', async (t) => {
  const doc = fakeDoc();
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    return { populate: () => ({ lean: async () => ({ ...doc }) }) };
  });
  t.mock.method(Product, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(SubProduct, 'find', () => ({ select: () => ({ lean: async () => [] }) }));

  const result = await productService.bulkUpdateProducts(
    [{ productId: String(id), name: 'New Name' }],
    actor
  );
  assert.equal(result.success, 1);
  assert.equal(doc.name, 'New Name');
  assert.notEqual(doc.slug, 'old-name', 'bulk rename regenerates the slug');
  assert.deepEqual(doc.nameAliases, ['Old Name']);
});

// Task 7 (spec 2026-11-17): approval must keep the tenant's submitted name
// findable when the admin renamed the product before approving. Idempotent
// with captures already made during review edits; no-op when never renamed.
const productDecisionNotification = require('../services/productDecisionNotification');

test('approveProduct keeps the submitted name findable when the admin renamed it', async (t) => {
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  const doc = fakeDoc({ name: 'Hennessy VSOP', submittedName: 'Henkessy', status: 'pending' });
  // approveProduct refetches through a populate chain after saving, so the
  // mock must stay chainable on that second call (same shape as stubLookups).
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    const chainable = { lean: async () => ({ ...doc }) };
    chainable.populate = () => chainable;
    return chainable;
  });
  await productService.approveProduct(String(id), actor);
  assert.equal(doc.status, 'approved');
  assert.deepEqual(doc.nameAliases, ['Henkessy']);
});

test('approveProduct is idempotent with review-edit captures', async (t) => {
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  // The rename already captured 'Henkessy' during review edits; approval must
  // not duplicate it.
  const doc = fakeDoc({
    name: 'Hennessy VSOP',
    submittedName: 'Henkessy',
    nameAliases: ['Henkessy'],
    status: 'pending',
  });
  // approveProduct refetches through a populate chain after saving, so the
  // mock must stay chainable on that second call (same shape as stubLookups).
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    const chainable = { lean: async () => ({ ...doc }) };
    chainable.populate = () => chainable;
    return chainable;
  });
  await productService.approveProduct(String(id), actor);
  assert.deepEqual(doc.nameAliases, ['Henkessy']);
});

test('approveProduct adds nothing when the name was never changed', async (t) => {
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  const doc = fakeDoc({ name: 'Same Name', submittedName: 'Same Name', status: 'pending' });
  // approveProduct refetches through a populate chain after saving, so the
  // mock must stay chainable on that second call (same shape as stubLookups).
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    const chainable = { lean: async () => ({ ...doc }) };
    chainable.populate = () => chainable;
    return chainable;
  });
  await productService.approveProduct(String(id), actor);
  assert.deepEqual(doc.nameAliases, []);
});

// docs/seo/gsc-404-trace-2026-12-01.md: a rename must keep the old slug so the
// storefront can 301 /product/<old-slug> instead of 404ing.
test('rename records the retired slug in previousSlugs', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'New Name' }, actor);
  assert.notEqual(doc.slug, 'old-name');
  assert.deepEqual(doc.previousSlugs, ['old-name']);
});

test('an explicit slug change records the retired slug', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { slug: 'brand-new-slug' }, actor);
  assert.equal(doc.slug, 'brand-new-slug');
  assert.deepEqual(doc.previousSlugs, ['old-name']);
});

test('same-name update records no slug history', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'Old Name' }, actor);
  assert.equal(doc.previousSlugs, undefined);
});
