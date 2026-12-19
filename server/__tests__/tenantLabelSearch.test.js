// server/__tests__/tenantLabelSearch.test.js
//
// 2026-12-19 — the tenant's own listing name (SubProduct.tenantLabel) must be
// what tenant-facing SEARCH matches, not only what is displayed. User: "while
// creating a purchase, the search should use the tenant's stored name… even the
// catalogue should use the tenant's product name".
//
//  - GET /api/subproducts?search= (purchase/sales line search, smart-search's
//    literal pass) → subproduct.service getMySubProducts.
//  - GET /api/subproducts?view=catalogue (purchase + sales catalogue modals)
//    → services/sales-catalogue buildCataloguePipeline.
//
// A stale label (written for another Product, relink guard 2026-12-07) is not
// the tenant's name any more and must neither match nor display. Platform-wide
// views (no tenant) keep the canonical Product.name.
//
// The aggregate expressions are also run on a real mongod when
// TENANT_LABEL_SEARCH_MONGO_URI points at a throwaway local database.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { tenantLabelSearchClause } = require('../utils/tenantLabel');
const { buildCataloguePipeline } = require('../services/sales-catalogue');

const oid = () => new mongoose.Types.ObjectId();

function chain(result) {
  const q = {
    select: () => q,
    populate: () => q,
    sort: () => q,
    skip: () => q,
    limit: () => q,
    lean: () => Promise.resolve(result),
  };
  return q;
}

function loadService(t, captured) {
  const Product = require('../models/Product');
  const SubProduct = require('../models/SubProduct');
  t.mock.method(Product, 'find', () => chain([]));
  t.mock.method(SubProduct, 'find', (filter) => {
    captured.filter = filter;
    return chain([]);
  });
  t.mock.method(SubProduct, 'countDocuments', async () => 0);
  return require('../services/subproduct.service');
}

const OPTS = { page: 1, limit: 50, sort: 'createdAt', order: 'desc', view: 'list' };

test('label search clause matches the label only while it belongs to the current product', () => {
  const regex = /monte/i;
  const clause = tenantLabelSearchClause(regex);
  assert.equal(clause.tenantLabel, regex);
  assert.deepEqual(clause.$or, [
    { tenantLabelProduct: null },
    { $expr: { $eq: ['$tenantLabelProduct', '$product'] } },
  ]);
});

test('tenant line search (GET /api/subproducts?search=) also matches the tenant label', async (t) => {
  const captured = {};
  const svc = loadService(t, captured);
  const tenant = oid();
  await svc.getMySubProducts(tenant, { ...OPTS, search: 'Monte' });
  const labelClause = captured.filter.$or.find((c) => c.tenantLabel);
  assert.ok(labelClause, 'search must OR a tenantLabel clause');
  assert.ok(labelClause.tenantLabel.test('my monte cristo'));
  assert.equal(captured.filter.tenant, tenant, 'stays tenant-scoped');
});

test('platform-wide search (no tenant) keeps matching the canonical name only', async (t) => {
  const captured = {};
  const svc = loadService(t, captured);
  await svc.getMySubProducts(undefined, { ...OPTS, search: 'Monte' });
  assert.equal(captured.filter.$or.some((c) => c.tenantLabel), false);
});

const renameStage = (pipeline) =>
  pipeline.find((stage) => stage.$set && stage.$set['product.name']);

test('tenant catalogue names and searches listings by the tenant label', () => {
  const { pipeline } = buildCataloguePipeline(String(oid()), { search: 'monte' });
  const project = pipeline.find((stage) => stage.$project && 'sku' in stage.$project).$project;
  assert.equal(project.tenantLabel, 1);
  assert.equal(project.tenantLabelProduct, 1);
  const rename = renameStage(pipeline);
  assert.ok(rename, 'product.name must be replaced by the active label');
  assert.equal(rename.$set['product.platformName'], '$product.name');
  // The rename runs before the $facet, so search, sort and count see the label.
  assert.ok(pipeline.indexOf(rename) < pipeline.findIndex((stage) => stage.$facet));
  const match = pipeline.at(-1).$facet.products[0].$match;
  const paths = match.$or.flatMap((clause) => Object.keys(clause));
  assert.ok(paths.includes('product.name'));
  assert.ok(paths.includes('product.platformName'), 'catalogue name still finds it');
});

test('platform catalogue (no tenant) keeps the canonical Product.name', () => {
  const { pipeline } = buildCataloguePipeline(undefined, { search: 'monte' });
  assert.equal(renameStage(pipeline), undefined);
  const match = pipeline.at(-1).$facet.products[0].$match;
  assert.equal(match.$or.some((clause) => 'product.platformName' in clause), false);
});

const uri = process.env.TENANT_LABEL_SEARCH_MONGO_URI;
test('real mongod: label search, stale label and catalogue rename', { skip: !uri }, async (t) => {
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:\d+\/tenant_label_search_test_\w*$/);
  await mongoose.connect(uri, { autoIndex: false, serverSelectionTimeoutMS: 3000 });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const db = mongoose.connection.db;
  const tenant = oid();
  const [p1, p2, p3, other] = [oid(), oid(), oid(), oid()];
  await db.collection('products').insertMany([
    { _id: p1, name: 'Montecristo Rum', type: 'spirit' },
    { _id: p2, name: 'Hennessy VS', type: 'spirit' },
    { _id: p3, name: 'Jameson', type: 'spirit' },
  ]);
  const [s1, s2, s3] = [oid(), oid(), oid()];
  await db.collection('subproducts').insertMany([
    // active label (recorded for this product)
    { _id: s1, tenant, product: p1, sku: 'A', sizes: [], tenantLabel: 'Monty Dark', tenantLabelProduct: p1, status: 'active' },
    // legacy label (no recorded product) — active
    { _id: s2, tenant, product: p2, sku: 'B', sizes: [], tenantLabel: '  Henny  ', status: 'active' },
    // stale label (written for another product) — ignored
    { _id: s3, tenant, product: p3, sku: 'C', sizes: [], tenantLabel: 'Monty Old', tenantLabelProduct: other, status: 'active' },
  ]);
  const SubProduct = require('../models/SubProduct');

  const found = await SubProduct.find({ tenant, ...tenantLabelSearchClause(/monty/i) }).lean();
  assert.deepEqual(found.map((d) => String(d._id)), [String(s1)], 'stale label must not match');

  const run = async (search) => {
    const { pipeline } = buildCataloguePipeline(String(tenant), { search });
    const [result] = await SubProduct.aggregate(pipeline).collation({ locale: 'en', strength: 2 });
    return result.products.map((p) => [p.product.name, p.product.platformName]);
  };
  assert.deepEqual(await run(''), [
    ['Henny', 'Hennessy VS'],
    ['Jameson', 'Jameson'],
    ['Monty Dark', 'Montecristo Rum'],
  ], 'label shown + sorted by it; stale label shows the catalogue name');
  assert.deepEqual(await run('monty'), [['Monty Dark', 'Montecristo Rum']]);
  assert.deepEqual(await run('hennessy'), [['Henny', 'Hennessy VS']], 'catalogue name still finds it');
});

test('staff listing details (GET /api/subproducts/listing-details) search + show the tenant label', async (t) => {
  const Product = require('../models/Product');
  const SubProduct = require('../models/SubProduct');
  const WarehouseAccessGrant = require('../models/WarehouseAccessGrant');
  const { getListingDetails } = require('../services/listingDetailsAccess');
  const tenant = oid();
  const product = oid();
  const captured = {};
  t.mock.method(Product, 'find', () => chain([]));
  t.mock.method(SubProduct, 'find', (filter) => {
    captured.filter = filter;
    const q = chain([{ _id: oid(), sku: 'A', product: { _id: product, name: 'Montecristo Rum' }, tenantLabel: 'Monty Dark', tenantLabelProduct: product }]);
    q.select = (fields) => { captured.select = fields; return q; };
    return q;
  });
  t.mock.method(SubProduct, 'countDocuments', async () => 1);
  t.mock.method(WarehouseAccessGrant, 'find', () => ({ lean: async () => [] }));
  const user = { _id: oid(), tenant, role: 'tenant_owner' };
  const result = await getListingDetails(user, tenant, { search: 'monty' });
  assert.ok(captured.filter.$or.some((c) => c.tenantLabel?.test('Monty Dark')));
  assert.match(captured.select, /tenantLabel tenantLabelProduct/);
  assert.equal(result.listings[0].product.name, 'Monty Dark');
  assert.equal(result.listings[0].product.platformName, 'Montecristo Rum');
});

test('POS combo builder products (GET /api/pos-combos/products) carry the tenant label as product.name', async (t) => {
  const SubProduct = require('../models/SubProduct');
  const router = require('../routes/posCombo.routes');
  const product = oid();
  let selected = '';
  t.mock.method(SubProduct, 'find', () => {
    const q = chain([{ _id: oid(), sku: 'A', sizes: [], product: { _id: product, name: 'Montecristo Rum' }, tenantLabel: 'Monty Dark', tenantLabelProduct: product }]);
    q.select = (fields) => { selected = fields; return q; };
    return q;
  });
  const layer = router.stack.find((l) => l.route?.path === '/products' && l.route.methods.get);
  const handler = layer.route.stack.at(-1).handle;
  let body;
  await handler({ tenant: { _id: oid() } }, { json: (b) => { body = b; } }, (err) => { throw err; });
  assert.match(selected, /tenantLabel tenantLabelProduct/);
  assert.equal(body.data.products[0].product.name, 'Monty Dark');
  assert.equal(body.data.products[0].product.platformName, 'Montecristo Rum');
});

test('inventory movements (GET /api/inventory/movements) name lines by the tenant label on tenant reads', async (t) => {
  const InventoryMovement = require('../models/InventoryMovement');
  const { getMovements } = require('../services/inventory.service');
  const product = { _id: oid(), name: 'Montecristo Rum' };
  const rows = () => [
    { _id: oid(), product, subProduct: { _id: oid(), sku: 'A', product, tenantLabel: 'Monty Dark', tenantLabelProduct: product._id } },
    { _id: oid(), product: { _id: oid(), name: 'Jameson' }, subProduct: { _id: oid(), sku: 'B', product: { name: 'Jameson' }, tenantLabel: 'Old', tenantLabelProduct: oid() } },
  ];
  const populates = [];
  t.mock.method(InventoryMovement, 'find', () => {
    const q = chain(rows());
    q.populate = (arg) => { populates.push(arg); return q; };
    return q;
  });
  t.mock.method(InventoryMovement, 'countDocuments', async () => 2);
  const tenantRead = await getMovements(oid(), {});
  const sp = populates.find((p) => p?.path === 'subProduct');
  assert.match(sp.select, /tenantLabel tenantLabelProduct/);
  const [labelled, stale] = tenantRead.data.movements;
  assert.equal(labelled.product.name, 'Monty Dark');
  assert.equal(labelled.product.platformName, 'Montecristo Rum');
  assert.equal(labelled.subProduct.product.name, 'Monty Dark');
  assert.equal(stale.product.name, 'Jameson', 'stale label ignored');
  const platformRead = await getMovements(null, {});
  assert.equal(platformRead.data.movements[0].product.name, 'Montecristo Rum', 'platform-wide keeps canonical');
});

test('restock planning + notifications evidence (services/restock/reader) names listings by the tenant label', async (t) => {
  const SubProduct = require('../models/SubProduct');
  const Warehouse = require('../models/Warehouse');
  const product = { _id: oid(), name: 'Montecristo Rum' };
  let selected = '';
  const bounded = (rows) => {
    const q = chain(rows);
    q.maxTimeMS = () => q;
    q.select = (fields) => { if (/tenantLabel/.test(fields)) selected = fields; return q; };
    return q;
  };
  t.mock.method(SubProduct, 'find', () => bounded([{ _id: oid(), sku: 'A', product, tenantLabel: 'Monty Dark', tenantLabelProduct: product._id }]));
  t.mock.method(Warehouse, 'find', () => bounded([]));
  // Stop right after the listings are named: the snapshot read is the next step.
  const stock = require('../services/tenantProductInsights.stock');
  let named;
  t.mock.method(stock, 'getStockSnapshots', async (_tenant, products) => { named = products; throw new Error('stop'); });
  const { readEvidence } = require('../services/restock/reader');
  await assert.rejects(readEvidence(oid(), { includeSales: false }), /stop/);
  assert.match(selected, /tenantLabel tenantLabelProduct/);
  assert.equal(named[0].product.name, 'Monty Dark');
  assert.equal(named[0].product.platformName, 'Montecristo Rum');
});
