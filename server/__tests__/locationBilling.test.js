'use strict';
// Phase 6 billing (owner decisions 2026-12-03, plan §3 Phase 6): ₦12k = one extra
// SHOP (a location with a POS register, or a 'store' location), each shop slot
// carries 2 registers (pooled); ₦20k = one extra PLAIN warehouse. No location is
// charged twice.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  locationAllowance, classifyLocations, locationLimitError,
} = require('../services/locationBilling.service');

const W = (id, type = 'warehouse') => ({ _id: id, type });

test('included capacity per plan (shops / registers / plain warehouses)', () => {
  const expected = {
    free_trial: [1, 2, 0], starter: [1, 2, 0], growth: [1, 2, 0],
    pro: [1, 2, 1], enterprise: [2, 4, 1], venue: [3, 6, 0],
  };
  for (const [plan, [shops, registers, warehouses]] of Object.entries(expected)) {
    assert.deepEqual(locationAllowance({ plan }), { shops, registers, warehouses }, plan);
  }
  assert.deepEqual(locationAllowance({ plan: 'custom' }), { shops: Infinity, registers: Infinity, warehouses: Infinity });
});

test('each paid extra shop adds one shop and two registers; extra warehouse adds one plain warehouse', () => {
  const tenant = { plan: 'pro', addOns: [{ type: 'extra_shop', quantity: 2 }, { type: 'extra_warehouse' }] };
  assert.deepEqual(locationAllowance(tenant), { shops: 3, registers: 6, warehouses: 2 });
});

test('plans that cannot buy add-ons ignore purchased rows', () => {
  assert.deepEqual(locationAllowance({ plan: 'growth', addOns: [{ type: 'extra_shop', quantity: 5 }] }), { shops: 1, registers: 2, warehouses: 0 });
});

test('a location is a shop if it has a register or is a store; otherwise a plain warehouse', () => {
  const { shops, plain } = classifyLocations(
    [W('a', 'store'), W('b', 'distribution_center'), W('c'), W('d')],
    ['b', 'b'],
  );
  assert.deepEqual([...shops].sort(), ['a', 'b']);
  assert.deepEqual([...plain].sort(), ['c', 'd']);
});

const usage = (over = {}) => ({ shops: 1, warehouses: 0, registers: 1, ...over });

test('a new store needs a free shop slot; a new plain warehouse needs a warehouse slot', () => {
  const allowance = locationAllowance({ plan: 'pro' }); // 1 / 2 / 1
  assert.match(locationLimitError(usage(), allowance, { add: 'shop' }).message, /shop/);
  assert.equal(locationLimitError(usage(), allowance, { add: 'warehouse' }), null);
  assert.match(locationLimitError(usage({ warehouses: 1 }), allowance, { add: 'warehouse' }).message, /warehouse/);
});

test('a register needs a free register; one placed at a plain warehouse also needs a shop slot', () => {
  const allowance = locationAllowance({ plan: 'pro' });
  assert.equal(locationLimitError(usage(), allowance, { register: true, intoPlain: false }), null);
  assert.match(locationLimitError(usage({ registers: 2 }), allowance, { register: true, intoPlain: false }).message, /register/);
  assert.match(locationLimitError(usage(), allowance, { register: true, intoPlain: true }).message, /shop/);
  const two = locationAllowance({ plan: 'enterprise' });
  assert.equal(locationLimitError(usage(), two, { register: true, intoPlain: true }), null);
});

test('the error carries the code and figures the billing screen reads', () => {
  const tenant = { plan: 'starter' };
  const err = locationLimitError(usage(), locationAllowance(tenant), { add: 'shop' }, tenant);
  assert.equal(err.code, 'ADD_ON_LIMIT_REACHED');
  assert.deepEqual(err.details, { addOn: 'extra_shop', used: 1, allowance: 1, currentPlan: 'starter' });
  assert.match(err.message, /Upgrade/);
});

test("Retail's location falls back to the oldest location when none is flagged default", async () => {
  // Live audit 2026-12-03: two Growth tenants have one location and no default,
  // so their only location read as a plain warehouse and showed "over".
  const Warehouse = require('../models/Warehouse');
  const { registerLocations } = require('../services/locationBilling.service');
  const { findOne } = Warehouse;
  const queries = [];
  Warehouse.findOne = (query) => {
    queries.push(query);
    const result = query.isDefault ? null : { _id: 'oldest' };
    const chain = { sort: () => chain, select: () => chain, lean: async () => result };
    return chain;
  };
  try {
    assert.deepEqual(await registerLocations({ _id: 't', posSettings: { shops: [] } }), ['oldest']);
    assert.equal(queries.length, 2);
  } finally { Warehouse.findOne = findOne; }
});
