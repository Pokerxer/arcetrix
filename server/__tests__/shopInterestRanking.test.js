const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Brand = require('../models/Brand');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const { searchProductsPublic } = require('../controllers/product.controller');
const { corsOptions } = require('../config/cors');
const { parseShopInterests, buildShopInterestScore } = require('../services/shopInterestRanking');

function mockCatalog(t, locationRows = []) {
  const catalogPipelines = [];
  t.mock.method(Order, 'aggregate', async () => []);
  const emptyQuery = { select: () => emptyQuery, limit: () => emptyQuery, lean: async () => [] };
  for (const model of [Brand, Category, SubCategory]) t.mock.method(model, 'find', () => emptyQuery);
  t.mock.method(Product, 'aggregate', async pipeline => {
    if (!pipeline.some(stage => stage.$lookup?.as === 'subProducts')) return [];
    catalogPipelines.push(pipeline);
    return pipeline.at(-1).$facet ? [{ page: [], count: [{ total: 48 }] }] : locationRows;
  });
  return catalogPipelines;
}

async function search(query = {}, interests, shoppingLocation) {
  const headers = { 'x-shop-interests': interests };
  let data;
  const response = { vary() {}, set() {}, status() { return this; }, json(body) { data = body.data; } };
  await searchProductsPublic({ query: { useEmbeddings: false, ...query }, method: 'GET', headers, shoppingLocation }, response, error => {
    throw error;
  });
  return data;
}

const interests = JSON.stringify(['subcategory:single-malt', 'category:whisky', 'type:whisky', 'subtype:single_malt', 'brand:macallan']);

test('shop affinity is weighted across taxonomy and ranked before the global page window', async t => {
  const pipelines = mockCatalog(t);
  const result = await search({ page: '2', limit: '24' }, interests);
  const [pipeline] = pipelines;
  const scoring = pipeline.find(stage => stage.$addFields?.shopInterestScore);
  assert.ok(scoring);
  const terms = scoring.$addFields.shopInterestScore.$add;
  assert.deepEqual(terms.filter((_, index) => index !== 3).map(term => term.$cond[0].$eq), [
    ['$subCategory.slug', 'single-malt'], ['$category.slug', 'whisky'], ['$type', 'whisky'],
    ['$brand.slug', 'macallan'],
  ]);
  const [subtypeField, subtypeTerm] = terms[3].$cond[0].$eq;
  assert.equal(subtypeTerm, 'single_malt');
  assert.deepEqual(subtypeField.$replaceAll.input.$replaceAll.input.$toLower.$trim.input.$convert.input, '$subType');
  assert.ok(terms[0].$cond[1] > terms[1].$cond[1]);
  assert.deepEqual(Object.keys(pipeline.at(-2).$sort), ['shopInterestScore', 'relevanceScore', 'averageRating', 'totalSold', '_id']);
  assert.deepEqual(pipeline.at(-1).$facet.page, [{ $skip: 24 }, { $limit: 24 }]);
  assert.equal(result.pagination.totalResults, 48);
});

test('malformed and oversized headers or query-only hints cannot affect the public sort', async t => {
  const pipelines = mockCatalog(t);
  for (const header of [undefined, '{', JSON.stringify(['category:$type']), JSON.stringify(['type:whisky', 'x'.repeat(1024)])]) {
    await search({ shopInterests: ['type:whisky'] }, header);
  }
  assert.equal(pipelines.length, 4);
  for (const pipeline of pipelines) {
    assert.deepEqual(Object.keys(pipeline.at(-2).$sort), ['relevanceScore', 'averageRating', 'totalSold', '_id']);
  }
});

test('an explicit sort, current search or sale bypasses affinity', async t => {
  const pipelines = mockCatalog(t);
  for (const filters of [{ sort: 'newest' }, { q: 'whisky' }, { onSale: 'true' }, { sortBy: 'rating' }]) {
    await search(filters, interests);
  }
  assert.equal(pipelines.length, 4);
  assert.ok(pipelines.every(pipeline => !pipeline.some(stage => stage.$addFields?.shopInterestScore)));
  assert.ok(pipelines[0].at(-2).$sort.createdAt);
  assert.ok(pipelines[3].at(-2).$sort.averageRating);
});

// Since 2026-12-03 a price-filtered search fetches the whole sorted match and
// filters + pages it in JS (prices are computed per tenant), so affinity
// ranking survives a price filter — it used to be skipped because the filter
// ran over one already-cut Mongo page.
test('price filtering without location ranks the whole match, then pages in JS', async t => {
  const pipelines = mockCatalog(t);
  const result = await search({ minPrice: '500', maxPrice: '1000' }, interests);
  const [pipeline] = pipelines;
  assert.equal(pipeline.some(stage => stage.$facet), false, 'no Mongo page window');
  assert.deepEqual(Object.keys(pipeline.at(-1).$sort), ['shopInterestScore', 'relevanceScore', 'averageRating', 'totalSold', '_id']);
  assert.equal(result.pagination.totalResults, 0);
  assert.equal(result.pagination.isExactCount, true);
});

test('a blank or junk price bound keeps the ordinary Mongo page window', async t => {
  const pipelines = mockCatalog(t);
  await search({ minPrice: '', maxPrice: 'abc' }, interests);
  assert.ok(pipelines[0].at(-1).$facet);
});

test('affinities are bounded, deduplicated and strongest for recent signals of the same kind', () => {
  const older = Array.from({ length: 25 }, (_, i) => `category:c${i}`);
  const id = new mongoose.Types.ObjectId();
  const list = parseShopInterests(JSON.stringify([`category:${id}`, 'category:whisky', 'category:WHISKY', ...older]));
  assert.equal(list.length, 19);
  assert.equal(list.filter(interest => interest.value === 'whisky').length, 1);
  const terms = buildShopInterestScore(list).$add;
  assert.deepEqual(terms[0].$cond[0].$eq, ['$category._id', id]);
  assert.ok(terms[0].$cond[1] > terms[1].$cond[1]);
});

test('public search uses bounded activity strengths when ranking before pagination', async t => {
  const pipelines = mockCatalog(t);
  const header = JSON.stringify([
    ['category:wine', 8], ['category:whisky', 24], ['category:gin', 99],
    ['category:vodka', -1], ['category:rum', '12'], ['category:WINE', 36],
  ]);
  await search({ page: '2', limit: '24' }, header);
  const [pipeline] = pipelines;
  const terms = pipeline.find(stage => stage.$addFields?.shopInterestScore).$addFields.shopInterestScore.$add;
  assert.deepEqual(terms.map(term => term.$cond[0].$eq[1]), ['wine', 'whisky', 'gin']);
  assert.deepEqual(terms.map(term => term.$cond[1]), [48, 144, 216]);
  assert.deepEqual(pipeline.at(-1).$facet.page, [{ $skip: 24 }, { $limit: 24 }]);
});

test('location-aware affinity ranks available products before pagination and retains the chosen offer', async t => {
  const oid = () => new mongoose.Types.ObjectId();
  const row = (name, lon, score, avail = 10) => ({
    _id: oid(), name, slug: name, images: [], shopInterestScore: score,
    subProducts: [{ _id: oid(), tenant: { _id: oid(), name, location: { lat: 0, lon }, revenueModel: 'commission' },
      sizes: [{ _id: oid(), size: '750ml', sellingPrice: 100, costPrice: 50, stock: avail, availableStock: avail,
        availability: avail ? 'available' : 'out_of_stock' }] }],
  });
  const near = row('near', 0.1, 0);
  const interested = row('interested', 2, 20);
  const unavailable = row('unavailable', 0.2, 100, 0);
  mockCatalog(t, [near, interested, unavailable]);
  const location = { lat: 0, lon: 0 };
  const first = await search({ limit: '1', fields: 'card' }, interests, location);
  const second = await search({ page: '2', limit: '1', fields: 'card' }, interests, location);
  assert.equal(first.products[0].name, 'interested');
  assert.equal(first.products[0].shoppingOffer.subProductId, String(interested.subProducts[0]._id));
  assert.equal(second.products[0].name, 'near');
  assert.equal(first.products[0].shopInterestScore, undefined);
});

test('browser preflight permits the taxonomy affinity header', () => {
  assert.ok(corsOptions.allowedHeaders.includes('x-shop-interests'));
});
