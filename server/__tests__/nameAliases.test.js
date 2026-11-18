// server/__tests__/nameAliases.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { captureNameAlias } = require('../utils/nameAliases');

test('captures the previous name on rename', () => {
  const product = { name: 'Hennessy VSOP 70cl', nameAliases: [] };
  assert.equal(captureNameAlias(product, 'Henkessy'), true);
  assert.deepEqual(product.nameAliases, ['Henkessy']);
});

test('ignores empty and same-as-current previous names', () => {
  const product = { name: 'Wine', nameAliases: [] };
  assert.equal(captureNameAlias(product, '   '), false);
  assert.equal(captureNameAlias(product, undefined), false);
  assert.equal(captureNameAlias(product, 'wine'), false, 'case-insensitive self-match');
  assert.deepEqual(product.nameAliases, []);
});

test('dedupes case-insensitively and keeps the first casing', () => {
  const product = { name: 'Current', nameAliases: ['Henkessy'] };
  assert.equal(captureNameAlias(product, 'HENKESSY'), false);
  assert.deepEqual(product.nameAliases, ['Henkessy']);
});

test('rename-back removes the alias that equals the current name', () => {
  // Product was A → B → back to A. Alias 'A' must not survive alongside name 'A'.
  const product = { name: 'A', nameAliases: ['A', 'B'] };
  captureNameAlias(product, 'B');
  assert.deepEqual(product.nameAliases, ['B']);
});

test('creates the aliases array when absent', () => {
  const product = { name: 'New' };
  assert.equal(captureNameAlias(product, 'Old'), true);
  assert.deepEqual(product.nameAliases, ['Old']);
});
