// Tenant-facing name for a listing (POS): own label unless written for another product.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { activeTenantLabel, withTenantProductName } = require('../utils/tenantLabel');

const product = { _id: 'p2', name: 'Jameson 70cl' };

test('label written for the current product is used', () => {
  assert.equal(activeTenantLabel({ tenantLabel: ' My J ', tenantLabelProduct: 'p2', product }), 'My J');
});
test('legacy label (no recorded product) is used', () => {
  assert.equal(activeTenantLabel({ tenantLabel: 'Old', tenantLabelProduct: null, product }), 'Old');
});
test('label written for another product is not used', () => {
  assert.equal(activeTenantLabel({ tenantLabel: 'Henkessy', tenantLabelProduct: 'p1', product }), '');
});
test('withTenantProductName swaps product.name and keeps platformName', () => {
  const out = withTenantProductName({ tenantLabel: 'My J', tenantLabelProduct: { _id: 'p2' }, product });
  assert.equal(out.product.name, 'My J');
  assert.equal(out.product.platformName, 'Jameson 70cl');
  assert.equal(product.name, 'Jameson 70cl', 'input not mutated');
});
test('withTenantProductName leaves listings without an active label alone', () => {
  const sp = { tenantLabel: 'Henkessy', tenantLabelProduct: 'p1', product };
  assert.equal(withTenantProductName(sp), sp);
  const bare = { product: null };
  assert.equal(withTenantProductName(bare), bare);
});
