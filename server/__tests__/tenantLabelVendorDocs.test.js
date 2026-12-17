'use strict';
// Vendor bills, vendor returns and purchase agreements show the tenant's own
// listing name on every tenant read path (2026-12-15, spec
// RESUME-2026-11-17-subproduct-tenant-label "Vendor documents"). Lines keep
// their subProductName snapshot; an ACTIVE label wins on read; stale labels and
// other tenants' listings are ignored. Models are stubbed — no database.
const test = require('node:test');
const assert = require('node:assert/strict');
const SubProduct = require('../models/SubProduct');
const VendorBill = require('../models/VendorBill');
const VendorReturn = require('../models/VendorReturn');
const PurchaseAgreement = require('../models/PurchaseAgreement');
const {
  applyTenantLineNames, VENDOR_BILL_LINES, VENDOR_RETURN_LINES, PURCHASE_AGREEMENT_LINES,
} = require('../utils/tenantLineNames');
const billCtrl = require('../controllers/vendorBill.controller');
const returnCtrl = require('../controllers/vendorReturn.controller');
const agreementCtrl = require('../controllers/purchaseAgreement.controller');

const A = '650000000000000000000001', B = '650000000000000000000002';
const P = '650000000000000000000009', OLD = '650000000000000000000008';
const SP = {
  labelled: '65000000000000000000a001',
  plain: '65000000000000000000a002',
  stale: '65000000000000000000a003',
  foreign: '65000000000000000000a004',
};
const listings = [
  { _id: SP.labelled, tenant: A, product: P, tenantLabel: 'Henkessy', tenantLabelProduct: P },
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

// A Mongoose-like query: chainable, awaitable, .lean() too. Docs get toObject.
const asDoc = (obj) => ({ ...obj, toObject: () => JSON.parse(JSON.stringify(obj)) });
function query(result) {
  const q = {};
  for (const m of ['populate', 'sort', 'skip', 'limit', 'select']) q[m] = () => q;
  q.lean = async () => JSON.parse(JSON.stringify(result));
  q.then = (ok, fail) => Promise.resolve(result).then(ok, fail);
  return q;
}
async function call(handler, req) {
  const res = { statusCode: 200, body: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  let err;
  await handler(req, res, (e) => { err = e; });
  if (err) throw err;
  return res;
}
const line = (id, name) => ({ subProductId: id, subProductName: name, quantity: 1 });
const names = (doc) => doc.items.map((i) => i.subProductName);

// ── shared rule, per document field set ────────────────────────────────────
for (const [label, fields] of [
  ['vendor bill', VENDOR_BILL_LINES],
  ['vendor return', VENDOR_RETURN_LINES],
  ['purchase agreement', PURCHASE_AGREEMENT_LINES],
]) {
  test(`${label}: label wins, no label keeps snapshot, stale + foreign ignored, tenant-scoped`, async (t) => {
    const calls = stubSubProducts(t);
    const [doc] = await applyTenantLineNames([{ items: [
      line(SP.labelled, 'Hennessy VSOP 70cl'),
      line(SP.plain, 'Snapshot plain'),
      line(SP.stale, 'Snapshot stale'),
      line(SP.foreign, 'Snapshot foreign'),
    ] }], A, fields);
    assert.deepEqual(names(doc), ['Henkessy', 'Snapshot plain', 'Snapshot stale', 'Snapshot foreign']);
    assert.equal(String(calls[0].tenant), A);
  });
}

// ── vendor bills ───────────────────────────────────────────────────────────
const bill = () => ({ _id: 'b1', tenant: A, items: [line(SP.labelled, 'Hennessy VSOP 70cl'), line(SP.plain, 'Snap')] });

test('vendor bill detail: lines and the attached returns show the tenant label', async (t) => {
  stubSubProducts(t);
  t.mock.method(VendorBill, 'findOne', () => query(asDoc(bill())));
  t.mock.method(VendorReturn, 'find', () => query([{ _id: 'r1', items: [line(SP.labelled, 'Hennessy VSOP 70cl')] }]));
  const res = await call(billCtrl.getVendorBill, { params: { id: 'b1' }, tenant: { _id: A } });
  assert.deepEqual(names(res.body.data), ['Henkessy', 'Snap']);
  assert.deepEqual(names(res.body.data.returns[0]), ['Henkessy']);
});

test('vendor bill list: lines show the tenant label', async (t) => {
  stubSubProducts(t);
  t.mock.method(VendorBill, 'updateMany', async () => ({}));
  t.mock.method(VendorBill, 'find', () => query([asDoc(bill())]));
  t.mock.method(VendorBill, 'countDocuments', async () => 1);
  const res = await call(billCtrl.getVendorBills, { query: {}, tenant: { _id: A } });
  assert.deepEqual(names(res.body.data[0]), ['Henkessy', 'Snap']);
  assert.equal(res.body.pagination.totalCount, 1);
});

// ── vendor returns ─────────────────────────────────────────────────────────
const vReturn = () => ({
  _id: 'r1', tenant: A, items: [line(SP.labelled, 'Hennessy VSOP 70cl'), line(SP.stale, 'Snap')],
  vendorBill: { _id: 'b1', items: [line(SP.labelled, 'Hennessy VSOP 70cl')] },
});

test('vendor return detail: lines and the populated bill show the tenant label', async (t) => {
  stubSubProducts(t);
  t.mock.method(VendorReturn, 'findOne', () => query(asDoc(vReturn())));
  const res = await call(returnCtrl.getVendorReturn, { params: { id: 'r1' }, user: { tenant: A } });
  assert.deepEqual(names(res.body.data), ['Henkessy', 'Snap']);
  assert.deepEqual(names(res.body.data.vendorBill), ['Henkessy']);
});

test('vendor return list: lines show the tenant label', async (t) => {
  stubSubProducts(t);
  t.mock.method(VendorReturn, 'aggregate', async () => [{ totalCount: 1 }]);
  t.mock.method(VendorReturn, 'countDocuments', async () => 1);
  t.mock.method(VendorReturn, 'find', () => query([asDoc(vReturn())]));
  const res = await call(returnCtrl.getVendorReturns, { query: {}, user: { tenant: A } });
  assert.deepEqual(names(res.body.data[0]), ['Henkessy', 'Snap']);
  assert.equal(res.body.stats.totalCount, 1);
});

// ── purchase agreements ────────────────────────────────────────────────────
const agreement = () => ({
  _id: 'a1', tenant: A, items: [line(SP.labelled, 'Hennessy VSOP 70cl'), line(SP.foreign, 'Snap')],
  tenderResponses: [{ vendorName: 'V', items: [line(SP.labelled, 'Hennessy VSOP 70cl')] }],
});

test('purchase agreement detail: lines and tender responses show the tenant label', async (t) => {
  stubSubProducts(t);
  t.mock.method(PurchaseAgreement, 'updateMany', async () => ({}));
  t.mock.method(PurchaseAgreement, 'findOne', () => query(asDoc(agreement())));
  const res = await call(agreementCtrl.getPurchaseAgreement, { params: { id: 'a1' }, tenant: { _id: A } });
  assert.deepEqual(names(res.body.data), ['Henkessy', 'Snap']);
  assert.deepEqual(names(res.body.data.tenderResponses[0]), ['Henkessy']);
});

test('purchase agreement list: lines show the tenant label', async (t) => {
  stubSubProducts(t);
  t.mock.method(PurchaseAgreement, 'updateMany', async () => ({}));
  t.mock.method(PurchaseAgreement, 'find', () => query([asDoc(agreement())]));
  t.mock.method(PurchaseAgreement, 'countDocuments', async () => 1);
  const res = await call(agreementCtrl.getPurchaseAgreements, { query: {}, tenant: { _id: A } });
  assert.deepEqual(names(res.body.data[0]), ['Henkessy', 'Snap']);
  assert.equal(res.body.pagination.total, 1);
});
