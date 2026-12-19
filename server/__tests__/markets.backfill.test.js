const test = require('node:test');
const assert = require('node:assert/strict');
const { planBackfill, planRevert, assertSafeUri, SOURCE } = require('../scripts/backfill-nigeria-market');

test('backfill assigns only unassigned Nigerian tenants; foreign ones go to review', () => {
  const plan = planBackfill([
    { _id: 1, country: 'Nigeria', address: { country: 'Nigeria' } },
    { _id: 2 },
    { _id: 3, country: 'Nigeria', marketAssignment: { marketId: 'NG' } },
    { _id: 4, country: 'United Kingdom', address: { country: 'United Kingdom' } },
    { _id: 5, country: 'Nigeria', address: { country: 'Italy' } },
  ]);
  assert.deepEqual(plan.assign, [1, 2]);
  assert.deepEqual(plan.skipAssigned, [3]);
  assert.deepEqual(plan.needsReview.map((r) => r._id), [4, 5]);
});

test('revert touches only rows this script wrote', () => {
  assert.deepEqual(planRevert([
    { _id: 1, marketAssignment: { source: SOURCE } },
    { _id: 2, marketAssignment: { source: 'admin' } },
    { _id: 3 },
  ]), [1]);
});

test('refuses missing or production URIs without explicit approval', () => {
  assert.throws(() => assertSafeUri(undefined), /--uri/);
  assert.throws(() => assertSafeUri('mongodb+srv://x.mongodb.net/db'), /production/);
  assert.doesNotThrow(() => assertSafeUri('mongodb://127.0.0.1:27017/test'));
});
