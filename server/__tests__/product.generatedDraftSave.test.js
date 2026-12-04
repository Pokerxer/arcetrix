const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Tag = require('../models/Tag');
const Flavor = require('../models/Flavor');
const embeddings = require('../utils/embeddings');

const embeddingStub = mock.method(embeddings, 'generateEmbedding', async () => null);
const { createProduct, updateProduct } = require('../services/product.service');
embeddingStub.mock.restore();

const admin = { _id: '507f191e810c19729de860ea', role: 'super_admin' };

function query(value) {
  return { select: () => query(value), populate: () => query(value), lean: async () => value };
}

test('product create saves generated catalogue values through model validation', async (t) => {
  t.mock.method(Product, 'findOne', () => query(null));
  let saved;
  const tag = new Tag({ name: 'single malt', slug: 'single-malt' });
  t.mock.method(Tag, 'find', async () => []);
  t.mock.method(Tag, 'exists', async ({ slug }) => slug === 'single-malt');
  t.mock.method(Tag, 'create', async (input) => {
    assert.equal(input.slug, 'single-malt-1');
    const created = new Tag({ ...input, _id: tag._id });
    await created.validate();
    return created;
  });
  t.mock.method(Tag, 'updateMany', async () => {});
  t.mock.method(Flavor, 'find', async () => []);
  t.mock.method(Product, 'create', async (input) => {
    saved = new Product(input);
    await saved.validate();
    return saved;
  });
  t.mock.method(Product, 'findById', () => query(saved.toObject()));

  const result = await createProduct({
    name: 'Draft Save Whisky',
    type: 'whisky',
    isAlcoholic: true,
    abv: 40,
    flavorProfile: ['fig', 'cloves'],
    tags: ['single malt', 'Single Malt'],
    standardSizes: ['miniature-50ml'],
    servingSize: '25 ml',
    servingsPerContainer: 2,
  }, admin);

  assert.deepEqual(result.product.tags.map(String), [String(tag._id)]);
  assert.deepEqual([...result.product.flavorProfile], ['fig', 'clove']);
  assert.deepEqual([...result.product.standardSizes], ['miniature-50ml']);
  assert.equal(result.product.servingSize, '25 ml');
  assert.equal(result.product.servingsPerContainer, 2);
});

test('product update saves an older generated draft and clears the count', async (t) => {
  const doc = new Product({
    name: 'Draft Edit Whisky', slug: 'draft-edit-whisky', type: 'whisky',
    servingSize: '25 ml', servingsPerContainer: 2,
  });
  const tag = new Tag({ name: 'single malt', slug: 'single-malt' });
  t.mock.method(Tag, 'find', async (filter) => {
    assert.deepEqual(filter.$or[0]._id.$in, [String(tag._id)]);
    assert.deepEqual(filter.$or[1].name.$in, []);
    return [tag];
  });
  const flavor = new Flavor({ name: 'Fig', value: 'fig' });
  t.mock.method(Flavor, 'find', async (filter) => {
    assert.deepEqual(filter.$or[0]._id.$in, [String(flavor._id)]);
    assert.deepEqual(filter.$or[1].value.$in, []);
    return [flavor];
  });
  let reads = 0;
  t.mock.method(Product, 'findById', () => ++reads === 1 ? Promise.resolve(doc) : query(doc.toObject()));
  t.mock.method(doc, 'save', async () => { await doc.validate(); return doc; });
  t.mock.method(SubProduct, 'find', () => query([]));

  const result = await updateProduct(doc._id.toString(), {
    servingsPerContainer: null,
    tags: [String(tag._id)],
    flavors: [String(flavor._id)],
    flavorProfile: ['fig', 'sweet', 'sugar', 'pepper', 'cloves'],
  }, admin);
  assert.deepEqual([...result.flavorProfile], ['fig', 'sweet', 'peppery', 'clove']);
  assert.equal(result.servingsPerContainer, undefined);
  assert.deepEqual(result.tags.map(String), [String(tag._id)]);
  assert.deepEqual(result.flavors.map(String), [String(flavor._id)]);
});
