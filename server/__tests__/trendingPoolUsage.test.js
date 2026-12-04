const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const Product = require('../models/Product');
const Sales = require('../models/Sales');
const SubProduct = require('../models/SubProduct');
const WarehouseStock = require('../models/WarehouseStock');
const marketCatalog = require('../services/marketCatalog');
const { runMarket } = require('../services/marketContext');
const { getTrendingProducts } = require('../services/product.service');

function mockCandidates(t) {
  const ranked = [new Types.ObjectId(), new Types.ObjectId()];
  t.mock.method(Sales, 'aggregate', async () => ranked.map(_id => ({ _id })));
  t.mock.method(marketCatalog, 'active', () => false);
  t.mock.method(marketCatalog, 'productFilter', async () => ({}));
  const query = {
    populate: () => query,
    select: () => query,
    lean: async () => [
      { _id: ranked[1], type: 'gift_set', images: [] },
      { _id: ranked[0], type: 'wine', images: [] },
    ],
  };
  t.mock.method(Product, 'find', () => query);
  return ranked;
}

test('location trending uses candidate IDs without loading unscoped offers first', async t => {
  const ranked = mockCandidates(t);
  t.mock.method(SubProduct, 'find', () => assert.fail('unscoped offer hydration'));
  t.mock.method(Product, 'distinct', async () => []);
  let candidateIds;
  t.mock.method(Product, 'aggregate', async pipeline => {
    for (const stage of pipeline) {
      if (stage.$match?._id?.$in) candidateIds = stage.$match._id.$in;
    }
    return [];
  });
  const products = await getTrendingProducts(1, 7, null, { shoppingLocation: { lat: 0, lon: 0 } });
  assert.deepEqual(products, []);
  assert.deepEqual(candidateIds?.map(String), ranked.map(String));
});

test('ordinary trending batches offer reads and preserves sales ranking', async t => {
  const ranked = mockCandidates(t);
  const query = { populate: () => query, select: () => query, lean: async () => [] };
  const find = t.mock.method(SubProduct, 'find', () => query);
  const products = await getTrendingProducts(2);
  assert.equal(find.mock.callCount(), 1);
  assert.deepEqual(find.mock.calls[0].arguments[0].product.$in.map(String), ranked.map(String));
  assert.deepEqual(products.map(product => String(product._id)), ranked.map(String));
});

test('batched offers preserve category eligibility and selected warehouse stock', async t => {
  const ranked = mockCandidates(t);
  const offers = ranked.map(product => ({
    _id: new Types.ObjectId(),
    product,
    tenant: { _id: new Types.ObjectId(), warehouseSettings: { marketplaceWarehouses: [new Types.ObjectId()] } },
    sizes: [{ _id: new Types.ObjectId(), sellingPrice: 100, availableStock: 40 }],
  }));
  const [wine, gift] = offers;
  t.mock.method(marketCatalog, 'active', () => true);
  t.mock.method(marketCatalog, 'eligibleGroups', async () => ({ beverage: [wine.tenant._id], gift: [gift.tenant._id] }));
  const query = { populate: () => query, select: () => query, lean: async () => [gift, wine] };
  const find = t.mock.method(SubProduct, 'find', () => query);
  const aggregate = t.mock.method(WarehouseStock, 'aggregate', async () => offers.map((offer, i) => ({
    tenant: offer.tenant._id,
    warehouse: offer.tenant.warehouseSettings.marketplaceWarehouses[0],
    subProduct: offer._id,
    size: offer.sizes[0]._id,
    stock: i + 2,
  })));

  const products = await runMarket('NG', () => getTrendingProducts(2), { marketplaceStock: true });
  assert.deepEqual(find.mock.calls[0].arguments[0].$or, offers.map(offer => ({
    product: { $in: [offer.product] }, tenant: { $in: [offer.tenant._id] },
  })));
  assert.equal(aggregate.mock.callCount(), 1);
  assert.deepEqual(products.map(product => product.availableAt[0]._id), offers.map(offer => offer._id));
  assert.deepEqual(products.map(product => product.stockInfo.availableStock), [2, 3]);
});
