'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { reportLocationFilter, locationSessionCount } = require('../services/posReportLocation.service');

const W = '6a3b6f48d710ec569505754d';

test('no ?warehouse= leaves the report unscoped', () => {
  assert.deepEqual(reportLocationFilter({ query: {} }), { applied: false, orders: {} });
});

// A till session can hold sales stamped at different locations (live Wyn City
// data: one Retail session, two posWarehouse values), so attribution is by the
// ORDER's own immutable posWarehouse, never by the session's warehouse.
test('?warehouse= scopes orders by posWarehouse only, not sessions', () => {
  const filter = reportLocationFilter({ query: { warehouse: W } });
  assert.equal(filter.applied, true);
  assert.ok(filter.orders.posWarehouse instanceof mongoose.Types.ObjectId);
  assert.equal(String(filter.orders.posWarehouse), W);
  assert.equal(filter.sessions, undefined);
});

test('a location report counts only the sessions its sales came from', () => {
  const orders = [{ posSessionId: 'a' }, { posSessionId: 'a' }, { posSessionId: 'b' }];
  assert.equal(locationSessionCount(orders), 2);
  assert.equal(locationSessionCount([]), 0);
});

test('a malformed or non-string ?warehouse= is rejected, never passed to Mongo', () => {
  for (const warehouse of ['nope', { $ne: null }, ['a', 'b']]) {
    assert.throws(() => reportLocationFilter({ query: { warehouse } }), /Invalid location/);
  }
});
