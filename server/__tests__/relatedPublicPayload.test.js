// Public product payloads must never carry platform/tenant economics.
//
// AGENTS.md hard rule (Workstream B): public responses never expose costPrice
// or vendor/platform economics. The related-products pipeline (and every other
// public product pipeline in product.service.js) computes its prices from a
// full internal pricing object — cost basis, tenant economics, revenue-model
// rates — and used to emit that object verbatim to anonymous visitors.
//
// The public shape is an ALLOWLIST (publicSizePricing in product.service.js):
// retail price, its display strings, and the storefront pack-rate trio. These
// tests walk the whole payload and fail on ANY forbidden key anywhere in it,
// so a future internal field added to a pricing literal cannot silently leak.
//
// Same harness style as relatedProductsPricing.test.js / productListPricing.test.js:
// the aggregate mock applies the pipeline's own $project to the fixture size,
// so only fields the pipeline actually requests reach the pricing math —
// exactly what Mongo does.

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Flavor = require('../models/Flavor');
const productService = require('../services/product.service');

// Keys that must never appear anywhere in a public product payload.
// (Exact-key match — `sellingPriceMarkupOverridePct` must not trip
// `sellingPrice`, so the walker compares whole key names.)
const FORBIDDEN_KEYS = new Set([
  // Cost basis / platform economics
  'costPrice', 'sellingPrice', 'tenantPrice', 'baseSellingPrice',
  'platformCostPrice', 'platformMargin', 'wholesalePrice',
  'packPlatformCostPrice',
  // Revenue-model economics (tenant + platform rates)
  'revenueModel', 'revenueModels', 'markupPercentage', 'commissionPercentage',
  'sellingPriceMarkupPercentage', 'packMarkupPercentage',
  'packCommissionPercentage', 'packRateMinUnits',
  'markupPct', 'commissionPct', 'platformMarkupPct', 'packMarkupPct',
  'packCommissionPct',
  // Per-size override economics
  'sellingPriceMarkupOverridePct', 'commissionPriceOverride',
  'platformMarkupOverridePct', 'packCommissionPriceOverride',
  'packPlatformMarkupOverridePct',
]);

/** Walk a payload and return the path of every forbidden key it carries. */
const findLeaks = (node, path = '$') => {
  if (Array.isArray(node)) {
    return node.flatMap((v, i) => findLeaks(v, `${path}[${i}]`));
  }
  if (node && typeof node === 'object') {
    return [
      ...Object.keys(node).filter((k) => FORBIDDEN_KEYS.has(k)).map((k) => `${path}.${k}`),
      ...Object.entries(node).flatMap(([k, v]) => findLeaks(v, `${path}.${k}`)),
    ];
  }
  return [];
};

/** Find the `sizes` $lookup's $project inside the pipeline the service built. */
const sizeProjection = (pipeline, lookupAs = 'subProducts') => {
  const subLookup = pipeline.find((s) => s.$lookup?.as === lookupAs);
  assert.ok(subLookup, `expected a ${lookupAs} $lookup`);
  const sizeLookup = subLookup.$lookup.pipeline.find((s) => s.$lookup?.as === 'sizes');
  assert.ok(sizeLookup, 'expected a sizes $lookup');
  const project = sizeLookup.$lookup.pipeline.find((s) => s.$project);
  assert.ok(project, 'expected a $project on the sizes lookup');
  return project.$project;
};

/** Apply Mongo projection semantics to a fixture size. */
const projectedSize = (projection, size) => {
  const out = { _id: size._id };
  for (const key of Object.keys(projection)) {
    if (key !== '_id' && key in size) out[key] = size[key];
  }
  return out;
};

// Live-scale numbers: cost 48,394.58 × the tenant's 15% markup = platform cost
// 55,653.77 → shelf price ₦59,200 under the undercut clamp (matches
// relatedProductsPricing.test.js).
const COST_PRICE = 48394.58;
const SELLING_PRICE = 59300;
const PRICE_NO_OVERRIDE = 59200;

const INTERNAL_TENANT = {
  _id: new mongoose.Types.ObjectId(),
  name: 'Wyn City',
  slug: 'wyn-city',
  logo: { url: 'https://cdn.example.com/wyn-city.png' },
  primaryColor: '#7c3aed',
  city: 'Abuja',
  state: 'FCT',
  country: 'Nigeria',
  // Every economics field a tenant document can carry — if ANY of them leaks
  // into a public payload, the deep walk below must fail.
  revenueModel: 'selling_price_markup',
  markupPercentage: 33,
  commissionPercentage: 9,
  sellingPriceMarkupPercentage: 21,
  packMarkupPercentage: 18,
  packCommissionPercentage: 7,
  packRateMinUnits: 6,
  defaultCurrency: 'NGN',
  location: { type: 'Point', coordinates: [7.4951, 9.0578] },
};

const INTERNAL_SIZE = () => ({
  _id: new mongoose.Types.ObjectId(),
  size: '70cl',
  displayName: '70cl',
  volumeMl: 700,
  sellingPrice: SELLING_PRICE,
  costPrice: COST_PRICE,
  wholesalePrice: 20000,
  compareAtPrice: 65000,
  currency: 'NGN',
  stock: 10,
  availableStock: 10,
  availability: 'available',
  sku: 'SZ-1',
  isDefault: true,
  sellingPriceMarkupOverridePct: 12.5,
  commissionPriceOverride: 55000,
  platformMarkupOverridePct: 30,
  packCommissionPriceOverride: 52000,
  discount: 5,
});

// ─────────────────────────────────────────────────────────────────
// 1. GET /api/products/:id/related (enrichRelatedProducts)
// ─────────────────────────────────────────────────────────────────

const relatedCardFor = async (t, { size = INTERNAL_SIZE(), subProduct = {} } = {}) => {
  const productId = new mongoose.Types.ObjectId();
  let projection = null;

  t.mock.method(Product, 'aggregate', async (pipeline) => {
    projection = sizeProjection(pipeline);
    const projected = projectedSize(projection, size);
    return [{
      _id: productId,
      name: 'Test Whisky',
      slug: 'test-whisky',
      images: [],
      platformMarkup: 15,
      platformDiscount: null,
      subProducts: [{
        _id: new mongoose.Types.ObjectId(),
        sku: 'SP-1',
        costPrice: COST_PRICE,
        baseSellingPrice: SELLING_PRICE,
        sellingPriceMarkupOverridePct: 12.5,
        commissionPriceOverride: 55000,
        sizes: [projected],
        tenant: INTERNAL_TENANT,
        ...subProduct,
      }],
    }];
  });

  const [card] = await productService.enrichRelatedProducts([{ _id: productId }], false);
  assert.ok(card, 'expected one enriched related card');
  return { card, projection };
};

test('related payload: no internal pricing/economics key anywhere (deep)', async (t) => {
  const { card } = await relatedCardFor(t);

  const leaks = findLeaks(card);
  assert.deepEqual(leaks, [], `internal fields leaked into the public related payload: ${leaks.join(', ')}`);
});

test('related payload keeps the retail price + size structure the rails need', async (t) => {
  const { card } = await relatedCardFor(t);

  const vendor = card.availableAt[0];
  const sizeRow = vendor.sizes[0];
  const pricing = sizeRow.pricing;

  assert.equal(typeof pricing.websitePrice, 'number');
  assert.ok(pricing.websitePrice > 0);
  assert.equal(pricing.currency, 'NGN');
  assert.equal(pricing.currencySymbol, '₦');
  // compareAtPrice stays a retail display price (string).
  assert.equal(typeof pricing.compareAtPrice, 'string');

  // The per-size structure the client rails walk is intact.
  assert.equal(sizeRow.size, '70cl');
  assert.equal(sizeRow.stock, 10);
  assert.equal(sizeRow.availability, 'available');
  assert.ok(sizeRow._id, 'size _id kept');
  // The advertised price is the retail shelf price the rails recompute from —
  // the exact value is pinned by relatedProductsPricing.test.js; here the
  // fixture carries override economics, so only the contract matters.
  assert.equal(typeof pricing.websitePrice, 'number');
  assert.ok(pricing.websitePrice > 0);
  assert.equal(Number(pricing.displayPrice), pricing.websitePrice);

  // The seller block the rails need is intact, and carries no economics.
  assert.equal(vendor.tenant.name, 'Wyn City');
  assert.equal(vendor.tenant.slug, 'wyn-city');
  assert.ok(vendor.priceRange, 'vendor priceRange kept');
  assert.equal(vendor.totalStock, 10);

  // Card-level retail surfaces survive.
  assert.ok(card.priceRange, 'card priceRange kept');
  assert.equal(card.pricingInfo.currenciesAvailable[0], 'NGN');
  assert.equal(card.availableAt.length, 1);
});

test('related payload: discount display info survives without economics', async (t) => {
  const { card } = await relatedCardFor(t, {
    subProduct: {
      isOnSale: true,
      saleType: 'percentage',
      saleDiscountValue: 10,
    },
  });

  const sizeRow = card.availableAt[0].sizes[0];
  assert.ok(sizeRow.discount, 'discount info kept');
  assert.equal(sizeRow.discount.hasDiscount, true);
  // originalPrice here is the pre-discount RETAIL price, not a cost field.
  assert.ok(sizeRow.discount.originalPrice > sizeRow.pricing.websitePrice);
  assert.ok(sizeRow.pricing.originalWebsitePrice > sizeRow.pricing.websitePrice);
});

// ─────────────────────────────────────────────────────────────────
// 2. GET /api/products (getAllProducts — the shop list)
// ─────────────────────────────────────────────────────────────────

const stubFilterSources = (t) => {
  t.mock.method(Product, 'distinct', async () => []);
  for (const Model of [Category, Brand, Flavor]) {
    t.mock.method(Model, 'find', () => ({ lean: async () => [] }));
  }
};

const listCardFor = async (t, { size = INTERNAL_SIZE(), subProduct = {} } = {}) => {
  let projection = null;
  let call = 0;

  stubFilterSources(t);
  t.mock.method(Product, 'countDocuments', async () => 1);
  t.mock.method(Product, 'aggregate', async (pipeline) => {
    // getAvailableFilters aggregates again after the price mapping.
    if (call++ > 0) return [];

    projection = sizeProjection(pipeline);
    const projected = projectedSize(projection, size);
    return [{
      _id: new mongoose.Types.ObjectId(),
      name: 'Test Whisky',
      slug: 'test-whisky',
      images: [],
      platformMarkup: 15,
      platformDiscount: null,
      createdAt: new Date(),
      // The pipeline renames the subProducts $lookup to activeSubProducts via
      // $addFields; the price mapping reads that name and nothing else.
      activeSubProducts: [{
        _id: new mongoose.Types.ObjectId(),
        sku: 'SP-1',
        costPrice: COST_PRICE,
        baseSellingPrice: SELLING_PRICE,
        sizes: [projected],
        tenant: INTERNAL_TENANT,
        ...subProduct,
      }],
    }];
  });

  const result = await productService.getAllProducts({ page: 1, limit: 20 });
  const listed = result.products[0];
  assert.ok(listed, 'expected one listed product');
  return { listed, projection };
};

test('shop list payload: no internal pricing/economics key anywhere (deep)', async (t) => {
  const { listed } = await listCardFor(t);

  const leaks = findLeaks(listed);
  assert.deepEqual(leaks, [], `internal fields leaked into the public shop list: ${leaks.join(', ')}`);
});

test('shop list keeps the retail price + size structure', async (t) => {
  const { listed } = await listCardFor(t);

  const pricing = listed.availableAt[0].sizes[0].pricing;
  assert.equal(typeof pricing.websitePrice, 'number');
  assert.ok(pricing.websitePrice > 0);
  assert.equal(pricing.currency, 'NGN');
  assert.equal(listed.availableAt[0].sizes[0].availability, 'available');
});
