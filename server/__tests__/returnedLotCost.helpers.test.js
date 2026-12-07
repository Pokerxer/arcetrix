const test = require('node:test');
const assert = require('node:assert/strict');
const { createdAfterReturn, emptiedByReturn, unblendAtReturn } = require('../services/returnedLotCost.helpers');

test('createdAfterReturn: a lot first made after the return never held those units', () => {
  const returnedAt = new Date('2026-11-16T08:17:47Z');
  assert.equal(createdAfterReturn({ lot: { createdAt: new Date('2026-12-03T12:30Z') }, returnedAt }), true);
  assert.equal(createdAfterReturn({ lot: { createdAt: new Date('2026-11-15T08:26Z') }, returnedAt }), false);
});

const arrivedAt = new Date('2026-11-15T08:26:37Z');
const returnedAt = new Date('2026-11-16T08:17:47Z');
const own = [
  { type: 'transfer_in', createdAt: arrivedAt, ownTransfer: true },
  { type: 'transfer_out', createdAt: returnedAt, ownTransfer: true },
];
const base = {
  lot: { createdAt: new Date('2026-11-15T08:26:38Z') },
  arrivedAt, returnedAt, receivedQty: 12, returnedQty: 12, otherLotsCreatedAt: [],
  movements: [...own, { type: 'transfer_in', createdAt: new Date('2026-11-16T13:28Z'), unitCost: 124500 }],
};

test('emptiedByReturn: lot the return took back to zero, refilled at a price', () => {
  assert.deepEqual(emptiedByReturn(base), { ok: true });
});

test('emptiedByReturn: partial return keeps the transfer in the lot', () => {
  assert.equal(emptiedByReturn({ ...base, returnedQty: 6 }).ok, false);
});

test('emptiedByReturn: lot that existed before the transfer is not provable', () => {
  assert.equal(emptiedByReturn({ ...base, lot: { createdAt: new Date('2026-11-01') } }).ok, false);
});

test('emptiedByReturn: another lot the return could have drawn from', () => {
  assert.equal(emptiedByReturn({ ...base, otherLotsCreatedAt: [new Date('2026-11-10')] }).ok, false);
  assert.equal(emptiedByReturn({ ...base, otherLotsCreatedAt: [new Date('2026-12-03')] }).ok, true);
});

test('emptiedByReturn: a sale between arrival and return breaks the proof', () => {
  const movements = [...base.movements, { type: 'sold', createdAt: new Date('2026-11-15T12:00Z') }];
  assert.equal(emptiedByReturn({ ...base, movements }).ok, false);
});

test('emptiedByReturn: an unpriced arrival after the return would not reset the cost', () => {
  const movements = [...own, { type: 'transfer_in', createdAt: new Date('2026-11-16T13:28Z') }];
  assert.equal(emptiedByReturn({ ...base, movements }).ok, false);
});

// WH-002 SKU-J8TAVB lot: 246 units @ 6,209.08 took in 6 @ 13,312.80 (TRF-000016)
// → 252 @ 6,378.22; the return took them back out, then only outflows (→ 168).
const unblendBase = {
  lot: { quantity: 168, unitCost: 6378.22 }, lotsAtWarehouse: 1, stockQty: 168,
  balanceAfterReturn: 246, returnedAt: new Date('2026-10-03T10:58Z'), returnedQty: 6, arrivalUnitCost: 13312.8,
  movements: [{ type: 'transfer_out', createdAt: new Date('2026-11-02') }],
};

test('unblendAtReturn: restores the cost the lot had before the returned transfer', () => {
  assert.deepEqual(unblendAtReturn(unblendBase), { ok: true, to: 6209.08 });
});

test('unblendAtReturn: refuses when anything arrived after the return', () => {
  const movements = [{ type: 'transfer_in', createdAt: new Date('2026-11-02'), unitCost: 13312.8 }];
  assert.equal(unblendAtReturn({ ...unblendBase, movements }).ok, false);
});

test('unblendAtReturn: refuses when the lot does not track stock or shares the line', () => {
  assert.equal(unblendAtReturn({ ...unblendBase, stockQty: 170 }).ok, false);
  assert.equal(unblendAtReturn({ ...unblendBase, lotsAtWarehouse: 2 }).ok, false);
  assert.equal(unblendAtReturn({ ...unblendBase, arrivalUnitCost: null }).ok, false);
});
