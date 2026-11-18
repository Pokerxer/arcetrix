// server/__tests__/productRenameAudit.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const AuditLog = require('../models/AuditLog');
const Product = require('../models/Product');
const productService = require('../services/product.service');
const { updateProduct } = require('../controllers/product.controller');

function makeRes() {
  return {
    statusCode: null,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

test('controller logs PRODUCT_RENAME with before/after names', async (t) => {
  const entries = [];
  t.mock.method(Product, 'findById', () => ({
    select: () => ({ lean: async () => ({ name: 'Old Name' }) }),
  }));
  t.mock.method(productService, 'updateProduct', async () => ({ name: 'New Name' }));
  t.mock.method(AuditLog, 'create', async (entry) => {
    entries.push(entry);
    return entry;
  });
  const req = {
    params: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' },
    body: { name: 'New Name' },
    user: { _id: 'admin1', role: 'super_admin' },
    tenant: null,
    ip: '127.0.0.1',
    headers: {},
  };
  const res = makeRes();
  await updateProduct(req, res);
  assert.equal(res.statusCode, 200);
  const entry = entries.find((e) => e.action === 'PRODUCT_RENAME');
  assert.ok(entry, 'audit entry written');
  assert.equal(entry.changes.before.name, 'Old Name');
  assert.equal(entry.changes.after.name, 'New Name');
});

test('no PRODUCT_RENAME entry when the name is unchanged', async (t) => {
  const entries = [];
  t.mock.method(Product, 'findById', () => ({
    select: () => ({ lean: async () => ({ name: 'Same' }) }),
  }));
  t.mock.method(productService, 'updateProduct', async () => ({ name: 'Same' }));
  t.mock.method(AuditLog, 'create', async (entry) => {
    entries.push(entry);
    return entry;
  });
  const req = {
    params: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' },
    body: { name: 'Same' },
    user: { _id: 'admin1', role: 'super_admin' },
    tenant: null,
    ip: '127.0.0.1',
    headers: {},
  };
  await updateProduct(req, makeRes());
  assert.equal(entries.find((e) => e.action === 'PRODUCT_RENAME'), undefined);
});
