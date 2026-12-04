// server/__tests__/slugHistory.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { captureSlugHistory, MAX_PREVIOUS_SLUGS } = require('../utils/slugHistory');

test('records the previous slug when the slug changes', () => {
  const product = { slug: 'martini-prosecco-doc-sparkling-wine', previousSlugs: [] };
  assert.equal(captureSlugHistory(product, 'martini-prosecco-doc'), true);
  assert.deepEqual(product.previousSlugs, ['martini-prosecco-doc']);
});

test('ignores empty and unchanged slugs', () => {
  const product = { slug: 'a', previousSlugs: [] };
  assert.equal(captureSlugHistory(product, ''), false);
  assert.equal(captureSlugHistory(product, undefined), false);
  assert.equal(captureSlugHistory(product, ' A '), false);
  assert.deepEqual(product.previousSlugs, []);
});

test('does not duplicate and drops the current slug on rename-back', () => {
  const product = { slug: 'a', previousSlugs: ['a', 'b'] };
  assert.equal(captureSlugHistory(product, 'b'), false);
  assert.deepEqual(product.previousSlugs, ['b']);
});

test('creates the array when absent and caps its length', () => {
  const product = { slug: 'now' };
  for (let i = 0; i < MAX_PREVIOUS_SLUGS + 5; i += 1) captureSlugHistory(product, `old-${i}`);
  assert.equal(product.previousSlugs.length, MAX_PREVIOUS_SLUGS);
  assert.equal(product.previousSlugs.at(-1), `old-${MAX_PREVIOUS_SLUGS + 4}`);
});
