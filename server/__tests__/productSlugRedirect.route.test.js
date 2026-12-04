// server/__tests__/productSlugRedirect.route.test.js
// GET /api/products/slug-redirect/:slug — retired slug → current slug.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const router = require('../routes/product.routes');

function findHandler() {
  const layer = router.stack.find((l) => l.route?.path === '/slug-redirect/:slug');
  assert.ok(layer, 'route registered');
  return layer.route.stack.at(-1).handle;
}

function call(handler, slug) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, headers: {},
      set(k, v) { this.headers[k] = v; return this; },
      status(c) { this.statusCode = c; return this; },
      json(body) { resolve({ status: this.statusCode, body, headers: this.headers }); return this; },
    };
    handler({ params: { slug } }, res, reject);
  });
}

test('resolves a retired slug of a published product', async (t) => {
  let filter;
  t.mock.method(Product, 'findOne', (f) => { filter = f; return { lean: async () => ({ slug: 'martini-prosecco-doc-sparkling-wine' }) }; });
  const r = await call(findHandler(), 'Martini-Prosecco-DOC');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, { slug: 'martini-prosecco-doc-sparkling-wine' });
  assert.deepEqual(filter, { previousSlugs: 'martini-prosecco-doc', status: 'approved', isPublished: true });
});

test('404s for unknown, malformed or self-referencing slugs', async (t) => {
  const handler = findHandler();
  t.mock.method(Product, 'findOne', () => ({ lean: async () => null }));
  assert.equal((await call(handler, 'never-existed')).status, 404);
  assert.equal((await call(handler, '../etc/passwd')).status, 404);
  t.mock.method(Product, 'findOne', () => ({ lean: async () => ({ slug: 'same' }) }));
  assert.equal((await call(handler, 'same')).status, 404);
});
