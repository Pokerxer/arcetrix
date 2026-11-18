// server/__tests__/productDecisionMessage.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isProductRenamed,
  buildProductDecisionMessage,
} = require('../services/notification.service');

test('isProductRenamed is case-insensitive and tolerant of missing fields', () => {
  assert.equal(isProductRenamed({ name: 'Hennessy', submittedName: 'hennessy' }), false);
  assert.equal(isProductRenamed({ name: 'Hennessy', submittedName: 'Henkessy' }), true);
  assert.equal(isProductRenamed({ name: 'Hennessy' }), false);
  assert.equal(isProductRenamed({}), false);
});

test('approval message announces the rename from the submitted name', () => {
  assert.equal(
    buildProductDecisionMessage(
      { name: 'Hennessy VSOP 70cl', submittedName: 'Henkessy' },
      'approved'
    ),
    'Your product "Henkessy" was approved as "Hennessy VSOP 70cl" and is now visible on the marketplace.'
  );
});

test('approval message is unchanged when not renamed', () => {
  assert.equal(
    buildProductDecisionMessage({ name: 'Wine', submittedName: 'Wine' }, 'approved'),
    'Your product "Wine" has been approved and is now visible on the marketplace.'
  );
});

test('rejection message addresses the tenant by their submitted name', () => {
  assert.equal(
    buildProductDecisionMessage(
      { name: 'Hennessy VSOP', submittedName: 'Henkessy' },
      'rejected',
      'Fix the volume'
    ),
    'Your product "Henkessy" has been rejected. Reason: Fix the volume'
  );
  assert.equal(
    buildProductDecisionMessage({ name: 'Wine' }, 'rejected', ''),
    'Your product "Wine" has been rejected. Reason: Not specified'
  );
});
