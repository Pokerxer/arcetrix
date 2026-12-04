'use strict';

const { createHash } = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const express = require('express');

const key = 'dhc_' + 'ab'.repeat(32);
const prefix = '/api/partners/v1/celebut';
const oid = () => new mongoose.Types.ObjectId();
const mongoUri = process.env.DRINKSHARBOUR_VENUE_TEST_MONGO_URI;

function configure(t, ids) {
  const settings = {
    CELEBUT_CATALOGUE_KEY_SHA256: createHash('sha256').update(key).digest('hex'),
    CELEBUT_CATALOGUE_PRODUCT_IDS: ids.join(','),
    MARKET_FOUNDATIONS_ENABLED: 'false',
  };
  for (const [name, value] of Object.entries(settings)) {
    const previous = process.env[name];
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
    process.env[name] = value;
  }
}

function start() {
  const app = express();
  app.use(prefix, require('../routes/celebutCatalogue.routes'));
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({ message: err.message });
  });

  return (path = '/products', options = {}) => new Promise(resolve => {
    const req = new IncomingMessage(new Socket());
    req.method = options.method || 'GET';
    req.url = prefix + path;
    req.headers = { authorization: 'Bearer ' + key, ...options.headers };
    const res = new ServerResponse(req);
    res.end = body => resolve({
      status: res.statusCode,
      headers: { get: name => res.getHeader(name) },
      json: () => JSON.parse(body),
    });
    app.handle(req, res);
  });
}

test('Celebut only accepts its dedicated key and validates request parameters', async t => {
  configure(t, [oid()]);
  const request = start();
  for (const authorization of ['', 'Bearer dhk_' + 'ab'.repeat(32), 'Bearer dhc_' + '00'.repeat(32)]) {
    assert.equal((await request('/products', { headers: { authorization } })).status, 401);
  }
  for (const route of ['/products?limit=0', '/products?limit=101', '/products?cursor=x',
    '/products?limit=1&limit=2', '/products?tenant=other', '/products/not-an-id']) {
    assert.equal((await request(route)).status, 400);
  }
  assert.equal((await request('/products', { method: 'POST' })).status, 405);
  delete process.env.CELEBUT_CATALOGUE_PRODUCT_IDS;
  assert.equal((await request()).status, 503);
});

test('the feed applies the catalogue scope and returns only public pricing fields', async t => {
  const Product = require('../models/Product');
  const SubProduct = require('../models/SubProduct');
  const Warehouse = require('../models/Warehouse');
  const WarehouseStock = require('../models/WarehouseStock');
  const [first, second, tenantId, listingId, sizeId, foreignSizeId, warehouse, foreignTenantId] =
    Array.from({ length: 8 }, oid);
  configure(t, [first, second]);

  const firstProduct = { _id: first, name: 'Wine', slug: 'wine', type: 'wine', originCountry: 'France', tastingNotes: { aroma: ['cherry'] }, foodPairings: ['pasta'],
    images: [{ url: 'https://images.example.com/wine.webp', uploadedBy: oid() }] };
  const leanQuery = rows => {
    const query = { then: (resolve, reject) => Promise.resolve(rows).then(resolve, reject) };
    for (const method of ['select', 'populate', 'sort', 'limit', 'session', 'lean']) query[method] = () => query;
    return query;
  };
  t.mock.method(Product, 'find', filter => {
    assert.deepEqual(filter._id, { $in: [String(first), String(second)] });
    assert.equal(filter.status, 'approved');
    assert.equal(filter.isPublished, true);
    assert.deepEqual(filter.publicationScope, { $ne: 'tenant_private' });
    assert.deepEqual(filter.$or, [{ catalogKind: { $exists: false } }, { catalogKind: 'beverage' }]);
    return leanQuery([firstProduct, { _id: second }]);
  });
  const size = { _id: sizeId, size: '750ml', volumeMl: 750, tenant: tenantId, subproduct: listingId,
    costPrice: 8000, sellingPrice: 11000, commissionPriceOverride: 11000, packCommissionPriceOverride: 9500, packaging: { type: "glass_bottle" }, unitsPerPack: 6, minOrderQuantity: 3, orderIncrement: 2, maxOrderQuantity: 9 };
  const large = { ...size, _id: oid(), size: '1L', volumeMl: 1000, sellingPrice: 19000,
    commissionPriceOverride: 19000, packCommissionPriceOverride: 17000, unitsPerPack: 4 };
  t.mock.method(SubProduct, 'find', filter => {
    assert.deepEqual(filter.product, { $in: [String(first)] });
    assert.equal(filter.isPublished, true);
    assert.deepEqual(filter.visibleInOnlineStore, { $ne: false });
    return leanQuery([{ _id: listingId, product: first,
      tenant: { _id: tenantId, revenueModel: 'commission', commissionPercentage: 13, packRateMinUnits: 4,
        warehouseSettings: { defaultWarehouse: warehouse } },
      sizes: [size, large, { ...size, _id: foreignSizeId, tenant: foreignTenantId }],
    }]);
  });
  t.mock.method(Warehouse, 'find', () => leanQuery([{ _id: warehouse, tenant: tenantId }]));
  t.mock.method(WarehouseStock, 'aggregate', async stages => {
    assert.deepEqual(stages[0].$match.$or, [{
      tenant: tenantId, warehouse: { $in: [warehouse] }, subProduct: listingId, size: { $in: [sizeId, large._id] },
    }]);
    return [{ tenant: tenantId, warehouse, subProduct: listingId, size: sizeId, stock: 14 }];
  });
  const response = await start()('/products?limit=1');
  assert.equal(response.status, 200, JSON.stringify(response.json()));
  assert.deepEqual(response.json(), {
    success: true,
    nextCursor: String(first),
    data: [{
      id: String(first), slug: 'wine', name: 'Wine', description: null, type: 'wine', originCountry: 'France', tastingNotes: { aroma: ['cherry'] }, foodPairings: ['pasta'],
      brand: null, category: null, subcategory: null, alcoholic: true, abv: null, currency: 'NGN',
      images: [{ url: firstProduct.images[0].url, alt: null }],
      variants: [{ id: String(sizeId), name: '750ml', volumeMl: 750, unitPrice: 11000, packPrice: { minQuantity: 6, unitPrice: 9500, totalPrice: 57000 }, unitsPerPack: 6, packagingType: "glass_bottle", minOrderQuantity: 3, orderIncrement: 2, maxOrderableQuantity: 8, available: true },
        { id: String(large._id), name: '1L', volumeMl: 1000, unitPrice: 19000, packPrice: { minQuantity: 4, unitPrice: 17000, totalPrice: 68000 }, unitsPerPack: 4, packagingType: "glass_bottle", minOrderQuantity: 3, orderIncrement: 2, maxOrderableQuantity: 0, available: false }],
    }],
  });
});

test('Celebut pages approved products and returns only public priced variants from eligible stock', {
  skip: !mongoUri && 'Requires a disposable MongoDB test instance',
}, async t => {
  const dbName = 'celebut_test_' + oid();
  await mongoose.connect(mongoUri, { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    // Models build their indexes in the background; an index build still in flight
    // recreates the collections after the drop and leaves an empty database behind.
    await Promise.allSettled(Object.values(mongoose.connection.models).map(model => model.init()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const db = mongoose.connection.db;
  const [first, second, privateProduct, draft, retail, excluded, unpublished] = Array.from({ length: 7 }, oid);
  const [tenant, hiddenTenant, warehouse, otherWarehouse, listing, hiddenListing, size, hiddenSize, foreignSize, noStockSize] =
    Array.from({ length: 10 }, oid);
  configure(t, [first, second, privateProduct, draft, retail, unpublished]);
  const product = { name: 'Wine', type: 'wine', status: 'approved', isPublished: true, isAlcoholic: true, abv: 13,
    images: [{ url: 'https://images.example.com/wine.webp', uploadedBy: oid() }] };
  await db.collection('products').insertMany([
    { ...product, _id: first, slug: 'first-wine' }, { ...product, _id: second, slug: 'second-wine' },
    { ...product, _id: privateProduct, publicationScope: 'tenant_private' }, { ...product, _id: draft, status: 'draft' },
    { ...product, _id: retail, catalogKind: 'retail' }, { ...product, _id: excluded }, { ...product, _id: unpublished, isPublished: false },
  ]);
  await db.collection('tenants').insertMany([
    // Tenant.slug is required and unique; omitting it collides on null once the index exists.
    { _id: tenant, slug: 'celebut-test-shop', status: 'approved', subscriptionStatus: 'active', revenueModel: 'selling_price_markup',
      sellingPriceMarkupPercentage: 10, warehouseSettings: { defaultWarehouse: warehouse } },
    { _id: hiddenTenant, slug: 'celebut-hidden-shop', status: 'suspended', subscriptionStatus: 'active' },
  ]);
  await db.collection('warehouses').insertMany([
    { _id: warehouse, tenant, isActive: true }, { _id: otherWarehouse, tenant, isActive: true },
  ]);
  await db.collection('subproducts').insertMany([
    { _id: listing, product: first, tenant, isPublished: true, status: 'active', costPrice: 3000, sizes: [size, foreignSize, noStockSize] },
    { _id: hiddenListing, product: first, tenant: hiddenTenant, isPublished: true, status: 'active', sizes: [hiddenSize] },
  ]);
  const variant = { size: '750ml', volumeMl: 750, status: 'active', currency: 'NGN', sellingPrice: 10000 };
  await db.collection('sizes').insertMany([
    { ...variant, _id: size, tenant, subproduct: listing }, { ...variant, _id: noStockSize, tenant, subproduct: listing },
    { ...variant, _id: foreignSize, tenant: hiddenTenant, subproduct: listing },
    { ...variant, _id: hiddenSize, tenant: hiddenTenant, subproduct: hiddenListing },
  ]);
  await db.collection('warehousestocks').insertMany([
    { tenant, warehouse, subProduct: listing, size, currentQuantity: 2, reservedQuantity: 1 },
    { tenant, warehouse: otherWarehouse, subProduct: listing, size: noStockSize, currentQuantity: 99 },
  ]);

  const request = start();
  const initial = await request('/products?limit=1');
  assert.equal(initial.status, 200);
  assert.match(initial.headers.get('cache-control'), /no-store/);
  const page = await initial.json();
  assert.equal(page.nextCursor, String(first));
  assert.deepEqual(page.data.map(row => row.id), [String(first)]);
  const next = await (await request('/products?limit=1&cursor=' + page.nextCursor)).json();
  assert.deepEqual(next.data.map(row => row.id), [String(second)]);
  assert.equal(next.nextCursor, null);
  assert.deepEqual(next.data[0].variants, []);
  const detail = await (await request('/products/' + first)).json();
  assert.deepEqual(detail.data, page.data[0]);
  assert.deepEqual(detail.data.images, [{ url: product.images[0].url, alt: null }]);
  assert.deepEqual(detail.data.variants, [
    { id: String(size), name: '750ml', volumeMl: 750, unitPrice: 11000, packPrice: null, unitsPerPack: 1, packagingType: null, minOrderQuantity: 1, orderIncrement: 1, maxOrderableQuantity: 1, available: true },
    { id: String(noStockSize), name: '750ml', volumeMl: 750, unitPrice: 11000, packPrice: null, unitsPerPack: 1, packagingType: null, minOrderQuantity: 1, orderIncrement: 1, maxOrderableQuantity: 0, available: false },
  ]);
  for (const id of [privateProduct, draft, retail, excluded, unpublished]) {
    assert.equal((await request('/products/' + id)).status, 404);
  }
});

test('order intake uses a separate key and the exact size pack rate', async t => {
  configure(t, [oid()]);
  const prior = process.env.CELEBUT_ORDERS_KEY_SHA256;
  t.after(() => {
    if (prior === undefined) delete process.env.CELEBUT_ORDERS_KEY_SHA256;
    else process.env.CELEBUT_ORDERS_KEY_SHA256 = prior;
  });
  const ordersKey = 'dhc_' + 'cd'.repeat(32);
  process.env.CELEBUT_ORDERS_KEY_SHA256 = createHash('sha256').update(ordersKey).digest('hex');
  const request = start();
  assert.equal((await request('/orders', { method: 'POST' })).status, 401);
  assert.equal((await request('/orders', { method: 'POST', headers: { authorization: 'Bearer ' + ordersKey } })).status, 400);
  const { orderLine } = require('../services/celebutOrders');
  const product = { _id: oid(), name: 'Wine', type: 'wine', isAlcoholic: true };
  const size = { _id: oid(), unitsPerPack: 6 };
  const row = {
    product, size, warehouse: oid(),
    offer: { _id: oid(), pricingTenant: { _id: oid(), revenueModel: 'commission', commissionPercentage: 13 } },
    pricing: { finalPrice: 18000, packUnitPrice: 16000, packThreshold: 6 },
    variant: { name: '750 ml', minOrderQuantity: 1, maxOrderableQuantity: 12, orderIncrement: 1 },
  };
  const line = { productId: String(product._id), quantity: 6, unitPriceMinor: 1600000 };
  assert.throws(() => orderLine(line, row, false), /Age verification/);
  assert.throws(() => orderLine({ ...line, unitPriceMinor: 1800000 }, row, true), /Price changed/);
  assert.throws(() => orderLine({ ...line, quantity: 13 }, row, true), /Quantity unavailable/);
  const result = orderLine(line, row, true);
  assert.equal(result.itemSubtotal, 96000);
  assert.equal(result.priceAtPurchase, 16000);
  assert.equal(result.packRateApplied, true);
  assert.equal(result.warehouse, row.warehouse);
});

test('Celebut retries return the same reserved order and changed payloads conflict', async t => {
  const Order = require('../models/Order');
  const catalogue = require('../services/celebutCatalogue.service');
  const mapped = require('../services/storefrontLocationOrders');
  const { submit } = require('../services/celebutOrders');
  const productId = String(oid());
  const sizeId = String(oid());
  let stored;
  t.mock.method(Order, 'findOne', () => ({ select: async () => stored }));
  t.mock.method(catalogue, 'orderOffers', async () => new Map([[sizeId, {
    product: { _id: productId, name: 'Water', type: 'water' },
    offer: { _id: oid(), pricingTenant: { _id: oid(), revenueModel: 'commission', commissionPercentage: 13 } },
    size: { _id: sizeId },
    warehouse: oid(),
    variant: { name: '500 ml', minOrderQuantity: 1, orderIncrement: 1, maxOrderableQuantity: 10 },
    pricing: { finalPrice: 1000 },
  }]]));
  const persist = t.mock.method(mapped, 'createMappedOrder', async (data, tenants, options) => {
    assert.equal(options.requireDefaultWarehouse, true);
    assert.equal(options.requireSameWarehouse, true);
    assert.equal(data.paymentStatus, 'pending');
    assert.equal(data.celebut.customerPaymentReference, 'pay-12');
    assert.match(data.items[0].fulfillmentLineId, /^[a-f0-9]{24}$/);
    stored = data;
    return data;
  });
  const input = { reference: 'order-12', customerPaymentReference: 'pay-12',
    recipient: { fullName: 'Example', phone: '+2348000000000', addressLine1: 'Example Street', city: 'Abuja', state: 'FCT' },
    items: [{ productId, sizeId, quantity: 2, unitPriceMinor: 100000 }] };
  const first = await submit([productId], input);
  assert.equal(first.replayed, false);
  assert.equal(first.order.subtotal, 2000);
  assert.equal((await submit([productId], input)).order.orderNumber, first.order.orderNumber);
  await assert.rejects(() => submit([productId], { ...input, giftMessage: 'Changed' }), /reference already used/i);
  assert.equal(persist.mock.callCount(), 1);
});

test('a Celebut order persists, settles into merchant queues and reports seller progress', {
  skip: !mongoUri && 'Requires a disposable MongoDB replica-set test instance',
}, async t => {
  const dbName = 'celebut_test_' + oid();
  await mongoose.connect(mongoUri, { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    await Promise.allSettled(Object.values(mongoose.connection.models).map(model => model.init()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const previous = process.env.MERCHANT_FULFILLMENT_ENABLED;
  t.after(() => { if (previous === undefined) delete process.env.MERCHANT_FULFILLMENT_ENABLED; else process.env.MERCHANT_FULFILLMENT_ENABLED = previous; });
  process.env.MERCHANT_FULFILLMENT_ENABLED = 'true';
  const db = mongoose.connection.db;
  const [wine, tenant, warehouse, listing, size] = Array.from({ length: 5 }, oid);
  configure(t, [wine]);
  await db.collection('tenants').insertOne({ _id: tenant, slug: 'celebut-order-shop', status: 'approved',
    subscriptionStatus: 'active', revenueModel: 'selling_price_markup', sellingPriceMarkupPercentage: 10,
    warehouseSettings: { defaultWarehouse: warehouse } });
  await db.collection('warehouses').insertOne({ _id: warehouse, tenant, name: 'Main', isActive: true });
  await db.collection('products').insertOne({ _id: wine, name: 'Wine', slug: 'order-wine', type: 'wine',
    status: 'approved', isPublished: true, isAlcoholic: true, abv: 13, tracksBatch: false });
  await db.collection('subproducts').insertOne({ _id: listing, product: wine, tenant, isPublished: true,
    status: 'active', costPrice: 8000, sizes: [size] });
  await db.collection('sizes').insertOne({ _id: size, tenant, subproduct: listing, size: '750ml', volumeMl: 750,
    status: 'active', currency: 'NGN', sellingPrice: 10000, stock: 5 });
  await db.collection('warehousestocks').insertOne({ tenant, warehouse, subProduct: listing, size,
    currentQuantity: 5, reservedQuantity: 0 });

  const orders = require('../services/celebutOrders');
  const body = { reference: 'CB-DB-1', customerPaymentReference: 'PAY-1', ageVerified: true,
    items: [{ productId: String(wine), sizeId: String(size), quantity: 2, unitPriceMinor: 1100000 }],
    recipient: { fullName: 'Recipient', phone: '+2348000000000', addressLine1: '1 Street', city: 'Abuja', state: 'FCT' } };
  const { order, replayed } = await orders.submit([String(wine)], body);
  assert.equal(replayed, false);
  assert.equal((await orders.submit([String(wine)], body)).replayed, true);
  const stock = await db.collection('warehousestocks').findOne({ size });
  assert.equal(stock.reservedQuantity, 2);

  const before = await orders.getOrder(order.orderNumber);
  assert.deepEqual([before.status, before.settlementStatus, before.merchandiseTotalMinor, before.fulfillment],
    ['confirmed', 'pending', 2200000, []]);

  const Order = require('../models/Order');
  const admin = { _id: oid(), role: 'admin' };
  await require('../services/celebutSettlement').confirmSettlement(await Order.findById(order._id), admin,
    { action: 'mark_paid', reference: 'BANK-1', amount: 22000 });
  const settled = await orders.getOrder(order.orderNumber);
  assert.equal(settled.settlementStatus, 'paid');
  assert.deepEqual(settled.fulfillment, ['pending']);
  assert.equal((await db.collection('orders').findOne({ _id: order._id })).merchantFulfillmentVersion, 1);
  assert.equal(await db.collection('merchantorders').countDocuments({ order: order._id }), 1);

  await db.collection('merchantorders').updateMany({ order: order._id }, { $set: { state: 'accepted' } });
  assert.deepEqual((await orders.getOrder(order.orderNumber)).fulfillment, ['processing']);
});
