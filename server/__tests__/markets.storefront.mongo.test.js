'use strict';
// Storefront market scoping on a disposable replica-set DB: a Nigerian shopper sees only
// Nigerian retailers (exactly as before), an England shopper (local preview) only English
// ones, and a forged or unlisted market falls back to Nigeria.
//
// Run:
//   DRINKSHARBOUR_VENUE_TEST_MONGO_URI='mongodb://127.0.0.1:29127/drinks_venue_test_markets?replicaSet=venuePhase0' \
//     node --test __tests__/markets.storefront.mongo.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');

const PREVIEW = {
  INTERNATIONAL_MARKETS_ENABLED: 'true',
  INTERNATIONAL_MARKETS_ACTIVE: 'GB-ENG',
  INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW: 'GB-ENG',
  MONGODB_URI: 'mongodb://127.0.0.1:29127/preview_check',
};
function withEnv(vars) {
  const prev = {};
  for (const [k, v] of Object.entries(vars)) { prev[k] = process.env[k]; if (v == null) delete process.env[k]; else process.env[k] = v; }
  return () => { for (const [k, v] of Object.entries(prev)) { if (v == null) delete process.env[k]; else process.env[k] = v; } };
}

async function seedRetailer({ name, slug, productName, productSlug, price, marketId }) {
  const oid = () => new mongoose.Types.ObjectId();
  const tenant = oid(), product = oid(), sub = oid(), size = oid();
  await require('../models/Tenant').collection.insertOne({
    _id: tenant, name, slug, status: 'approved', isActive: true, subscriptionStatus: 'active', productCount: 1,
    revenueModel: 'markup', markupPercentage: 0,
    ...(marketId ? { marketAssignment: { marketId, version: 1 } } : {}),
  });
  await require('../models/Product').collection.insertOne({
    _id: product, name: productName, slug: productSlug, type: 'wine', status: 'approved', isPublished: true, isAlcoholic: true,
  });
  await require('../models/SubProduct').collection.insertOne({
    _id: sub, tenant, product, sku: `${slug}-sku`, status: 'active', isPublished: true, visibleInOnlineStore: true,
    baseSellingPrice: price, costPrice: price / 2, sizes: [size], totalStock: 10, availableStock: 10,
  });
  await require('../models/Size').collection.insertOne({
    _id: size, tenant, subproduct: sub, size: '75cl', displayName: '75cl', status: 'active', availability: 'available',
    sellingPrice: price, costPrice: price / 2, stock: 10, availableStock: 10, sku: `${slug}-size`,
  });
}

test('storefront market scopes products and stores', { skip: !uri, timeout: 120000 }, async (t) => {
  await connectVenueMongo(t, 'storefront_market');
  t.after(withEnv({ INTERNATIONAL_MARKETS_ENABLED: null, INTERNATIONAL_MARKETS_ACTIVE: null, INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW: null }));
  await seedRetailer({ name: 'Lagos Cellar', slug: 'lagos-cellar', productName: 'Naija Red', productSlug: 'naija-red', price: 15000 });
  await seedRetailer({ name: 'Soho Cellar', slug: 'soho-cellar', productName: 'London Claret', productSlug: 'london-claret', price: 25, marketId: 'GB-ENG' });

  const app = express();
  app.use('/products', require('../routes/product.routes'));
  app.use('/stores', require('../routes/store.routes'));
  app.use('/storefront-markets', require('../routes/storefrontMarkets.routes'));
  app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ message: error.message }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const get = async (path, market) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers: market ? { 'x-dh-market': market } : {} });
    return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control'), vary: r.headers.get('vary') };
  };
  const productNames = (r) => (r.body.data.products || []).map((p) => p.name).sort();
  const storeNames = (r) => r.body.data.stores.map((s) => s.name).sort();

  await t.test('flags off: Nigeria only, and a forged GB header changes nothing', async () => {
    for (const market of [undefined, 'GB-ENG']) {
      const list = await get('/products?limit=20', market);
      assert.equal(list.status, 200);
      assert.deepEqual(productNames(list), ['Naija Red']);
      assert.deepEqual(storeNames(await get('/stores', market)), ['Lagos Cellar']);
    }
    assert.match((await get('/products?limit=20')).vary || '', /x-dh-market/i);
    assert.equal((await get('/products/slug/london-claret')).status, 404);
    assert.equal((await get('/stores/soho-cellar')).status, 404);
    assert.deepEqual((await get('/storefront-markets')).body.data.markets.map((m) => m.id), ['NG']);
  });

  await t.test('local preview: England sees only the English retailer', async () => {
    const restore = withEnv(PREVIEW);
    try {
      assert.deepEqual((await get('/storefront-markets')).body.data.markets.map((m) => m.id), ['NG', 'GB-ENG']);
      const gb = await get('/products?limit=20', 'GB-ENG');
      assert.deepEqual(productNames(gb), ['London Claret']);
      assert.equal(gb.cache, 'private, no-store');
      assert.deepEqual(productNames(await get('/products/search?limit=20', 'GB-ENG')), ['London Claret']);
      assert.deepEqual(productNames(await get('/products?limit=20')), ['Naija Red'], 'Nigeria unchanged with flags on');
      assert.deepEqual(storeNames(await get('/stores', 'GB-ENG')), ['Soho Cellar']);
      assert.equal((await get('/stores/soho-cellar', 'GB-ENG')).status, 200);
      assert.equal((await get('/stores/lagos-cellar', 'GB-ENG')).status, 404);
      assert.equal((await get('/products/slug/london-claret', 'GB-ENG')).status, 200);
      assert.equal((await get('/products/slug/naija-red', 'GB-ENG')).status, 404);
      assert.equal((await get('/products/slug/london-claret')).status, 404, 'no cross-border listing in Nigeria');
      assert.deepEqual(productNames(await get('/products?limit=20&market=GB-ENG')), ['Naija Red'], 'query param cannot pick a market');
    } finally { restore(); }
  });
});
