'use strict';
// Saved orders show the tenant's CURRENT own name on tenant-facing read paths
// (2026-12-07). Orders keep no name snapshot, so a rename after the sale shows
// up in history. Customers and platform admins keep Product.name.
const test = require('node:test');
const assert = require('node:assert/strict');
const { tenantItemName } = require('../utils/tenantLabel');
const orderAccess = require('../services/orderAccess');
const { mapReportOrder } = require('../services/posReportOrder.service');
const { buildProductBreakdown } = require('../controllers/pos.report.controller');

const A = '650000000000000000000001', C = '650000000000000000000003';
const P = '650000000000000000000009', OLD = '650000000000000000000008';
const product = { _id: P, name: 'Hennessy VSOP 70cl', slug: 'hennessy-vsop', images: [] };
const labelled = { _id: 'sp1', name: 'x', sku: 'S1', tenantLabel: 'Henkessy', tenantLabelProduct: P, product: P };
const item = (sp = labelled) => ({ tenant: A, quantity: 1, priceAtPurchase: 100, itemSubtotal: 100, product, subproduct: sp });
const order = (it = item()) => ({ _id: '650000000000000000000004', user: C, source: 'pos', status: 'delivered', items: [it] });

test('tenantItemName: own label, else platform name', () => {
  assert.equal(tenantItemName(item()), 'Henkessy');
  assert.equal(tenantItemName(item({ ...labelled, tenantLabel: null })), 'Hennessy VSOP 70cl');
  assert.equal(tenantItemName(item({ ...labelled, tenantLabelProduct: OLD })), 'Hennessy VSOP 70cl', 'stale label hidden');
  assert.equal(tenantItemName({ product, subproduct: 'sp1' }), 'Hennessy VSOP 70cl', 'unpopulated sub-product');
  assert.equal(tenantItemName({ product: null }), '');
});

test('tenant order view shows their own name and keeps platformName', () => {
  const view = orderAccess.project(order(), { _id: A, tenant: A, role: 'tenant_admin' });
  assert.equal(view.items[0].product.name, 'Henkessy');
  assert.equal(view.items[0].product.platformName, 'Hennessy VSOP 70cl');
  assert.equal(JSON.stringify(view).includes('tenantLabelProduct'), false, 'label internals not leaked');
});

test('customer and platform views keep the platform name', () => {
  const customer = orderAccess.project(order(), { _id: C, role: 'customer' });
  assert.equal(customer.items[0].product.name, 'Hennessy VSOP 70cl');
  assert.equal(JSON.stringify(customer).includes('Henkessy'), false);
  const platform = orderAccess.project(order(), { _id: 'adm', role: 'super_admin', permissions: ['orders:read'] });
  assert.equal(platform.items[0].product.name, 'Hennessy VSOP 70cl');
});

test('POS report lines (order list / session / analysis) use the tenant name', () => {
  const mapped = mapReportOrder({ ...order(), refunds: [], lineNetTotals: [{ netSales: 100, netQuantity: 1, returnedQuantity: 0 }] });
  assert.equal(mapped.items[0].name, 'Henkessy');
});

test('POS Z-report product breakdown uses the tenant name', () => {
  const rows = buildProductBreakdown([order()]);
  assert.equal(rows[0].name, 'Henkessy');
});
