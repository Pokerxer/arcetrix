'use strict';
// Tenant documents (purchase/sales orders, transfers) show the tenant's CURRENT
// own listing name on read — utils/tenantLineNames, spec 2026-12-14 "Documents".
// SubProduct.find is stubbed to honour the {_id:$in, tenant} filter so the
// tenant scope is part of what is tested.
const test = require('node:test');
const assert = require('node:assert/strict');
const SubProduct = require('../models/SubProduct');
const {
  applyTenantLineNames, applyTenantLineName, PURCHASE_LINES, SALES_LINES,
} = require('../utils/tenantLineNames');

const A = '650000000000000000000001', B = '650000000000000000000002';
const P = '650000000000000000000009', OLD = '650000000000000000000008';
const SP = {
  labelled: '65000000000000000000a001',
  plain: '65000000000000000000a002',
  stale: '65000000000000000000a003',
  foreign: '65000000000000000000a004',
};
const listings = [
  { _id: SP.labelled, tenant: A, product: P, tenantLabel: ' Henkessy ', tenantLabelProduct: P },
  { _id: SP.plain, tenant: A, product: P, tenantLabel: null },
  { _id: SP.stale, tenant: A, product: P, tenantLabel: 'Old name', tenantLabelProduct: OLD },
  { _id: SP.foreign, tenant: B, product: P, tenantLabel: 'Not yours', tenantLabelProduct: P },
];

function stubSubProducts(t) {
  const calls = [];
  t.mock.method(SubProduct, 'find', (filter) => {
    calls.push(filter);
    const ids = (filter._id?.$in || []).map(String);
    const rows = listings.filter((sp) => ids.includes(String(sp._id)) && String(sp.tenant) === String(filter.tenant));
    const q = { select: () => q, lean: async () => rows };
    return q;
  });
  return calls;
}

const sale = (items) => ({ _id: 'so1', items });

test('an active tenant label wins over the saved name', async (t) => {
  stubSubProducts(t);
  const [doc] = await applyTenantLineNames([sale([{ subproduct: SP.labelled, name: 'Hennessy VSOP 70cl' }])], A, SALES_LINES);
  assert.equal(doc.items[0].name, 'Henkessy');
});

test('a line without a label keeps its snapshot', async (t) => {
  stubSubProducts(t);
  const [doc] = await applyTenantLineNames([sale([
    { subproduct: SP.plain, name: 'Snapshot name' },
    { subproduct: SP.labelled, name: 'Hennessy VSOP 70cl' },
  ])], A, SALES_LINES);
  assert.equal(doc.items[0].name, 'Snapshot name');
  assert.equal(doc.items[1].name, 'Henkessy');
});

test('a stale label (listing relinked to another product) is ignored', async (t) => {
  stubSubProducts(t);
  const [doc] = await applyTenantLineNames([sale([{ subproduct: SP.stale, name: 'Snapshot' }])], A, SALES_LINES);
  assert.equal(doc.items[0].name, 'Snapshot');
});

test("another tenant's listing never names this tenant's line", async (t) => {
  const calls = stubSubProducts(t);
  const [doc] = await applyTenantLineNames([sale([{ subproduct: SP.foreign, name: 'Snapshot' }])], A, SALES_LINES);
  assert.equal(doc.items[0].name, 'Snapshot');
  assert.equal(String(calls[0].tenant), A, 'the lookup is tenant-scoped');
});

test('section and note lines are untouched and not looked up', async (t) => {
  const calls = stubSubProducts(t);
  const section = { lineType: 'section', subproduct: SP.labelled, name: 'Spirits' };
  const note = { lineType: 'note', subproduct: SP.labelled, name: 'Deliver after 5pm' };
  const [doc] = await applyTenantLineNames([sale([section, note])], A, SALES_LINES);
  assert.deepEqual(doc.items, [section, note]);
  assert.equal(calls.length, 0, 'no product lines → no SubProduct query');
});

test('purchase lines use subProductId/subProductName and populated refs', async (t) => {
  stubSubProducts(t);
  const po = { items: [{ subProductId: { _id: SP.labelled }, subProductName: 'Hennessy VSOP 70cl' }] };
  const named = await applyTenantLineName(po, A, PURCHASE_LINES);
  assert.equal(named.items[0].subProductName, 'Henkessy');
  assert.equal(po.items[0].subProductName, 'Hennessy VSOP 70cl', 'input document not mutated');
});

test('documents without lines, and no tenant, pass through without a query', async (t) => {
  const calls = stubSubProducts(t);
  const docs = await applyTenantLineNames([{ _id: 'x' }, null], A, SALES_LINES);
  assert.deepEqual(docs, [{ _id: 'x' }, null]);
  const [doc] = await applyTenantLineNames([sale([{ subproduct: SP.labelled, name: 'Snap' }])], null, SALES_LINES);
  assert.equal(doc.items[0].name, 'Snap');
  assert.equal(calls.length, 0);
});

// Item 1 (2026-12-14): the grouped sales list (`groupBy`) names lines too. Its
// fetch currently projects `-items`, so this only bites if lines are ever
// loaded there — pinned so the two list paths cannot drift apart.
test('grouped sales list docs carry the tenant line name', async (t) => {
  stubSubProducts(t);
  const SalesOrder = require('../models/SalesOrder');
  const ctrl = require('../controllers/salesOrder.controller');
  const row = { _id: '65000000000000000000b001', salesperson: 'Ada', currency: 'NGN', total: 10,
    items: [{ subproduct: SP.labelled, name: 'Hennessy VSOP 70cl' }] };
  const q = {};
  for (const m of ['sort', 'populate', 'skip', 'limit', 'select']) q[m] = () => q;
  q.lean = async () => [row];
  t.mock.method(SalesOrder, 'find', () => q);
  t.mock.method(SalesOrder, 'countDocuments', async () => 1);
  const res = { status() { return res; }, json(b) { res.body = b; return res; } };
  await ctrl.getSalesOrders({ query: { groupBy: 'salesperson' }, tenant: { _id: A }, user: { role: 'tenant_admin' } },
    res, (err) => { if (err) throw err; });
  assert.equal(res.body.groups[0].docs[0].items[0].name, 'Henkessy');
  assert.equal(res.body.groups[0].count, 1);
});
