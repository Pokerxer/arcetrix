const test = require('node:test');
const assert = require('node:assert/strict');
const { effectiveMinimum, configuredMinimum, stockLevel } = require('../services/stockLevel');
const { computeStockFlags } = require('../services/warehouseStock.helpers');
const { normalizeStock } = require('../services/tenantProductInsights.stock');
const { VERSION } = require('../services/restock/minimum');

const now = new Date('2026-12-15T12:00:00Z');
const freshAuto = {
  version: VERSION,
  status: 'active',
  units: 30,
  calculatedAt: now,
  validUntil: new Date(now.getTime() + 86400000),
};

test('out = nothing on hand; fully reserved stock is low, not out', () => {
  assert.equal(stockLevel(0, 0, 5), 'out_of_stock');
  assert.equal(stockLevel(-2, 0, 5), 'out_of_stock');
  assert.equal(stockLevel(6, 6, 5), 'low_stock');
  assert.equal(stockLevel(6, 0, 5), 'in_stock');
  assert.equal(stockLevel(5, undefined, 5), 'low_stock');
  assert.equal(stockLevel(null, 0, 5), null);
});

test('effective minimum: automatic → line → product → tenant → 10', () => {
  const tenant = { lowStockThreshold: 4 };
  assert.deepEqual(
    effectiveMinimum({ automaticMinimum: freshAuto, minStockLevel: 8, productThreshold: 6 }, tenant, now),
    { units: 30, source: 'automatic' },
  );
  assert.deepEqual(configuredMinimum({ minStockLevel: 8, productThreshold: 6 }, tenant), { units: 8, source: 'line' });
  assert.deepEqual(configuredMinimum({ minStockLevel: 0, productThreshold: 6 }, tenant), { units: 6, source: 'product' });
  assert.deepEqual(configuredMinimum({ productThreshold: 0 }, tenant), { units: 0, source: 'product' });
  assert.deepEqual(configuredMinimum({}, tenant), { units: 4, source: 'tenant' });
  assert.deepEqual(configuredMinimum({}, {}), { units: 10, source: 'default' });
  const stale = { ...freshAuto, validUntil: new Date(now.getTime() - 1) };
  assert.equal(effectiveMinimum({ automaticMinimum: stale, minStockLevel: 8 }, tenant, now).units, 8);
});

test('analysis flags and notification stock agree on the same line', () => {
  const tenant = { lowStockThreshold: 4 };
  const cases = [
    { currentQuantity: 6, reservedQuantity: 6, minStockLevel: 0 }, // fully reserved
    { currentQuantity: 7, reservedQuantity: 0, minStockLevel: 8 }, // line minimum
    { currentQuantity: 7, reservedQuantity: 0, minStockLevel: 0 }, // product minimum 6 → in
    { currentQuantity: 0, reservedQuantity: 0, minStockLevel: 0 },
    { currentQuantity: 20, reservedQuantity: 0, minStockLevel: 0, automaticMinimum: freshAuto },
  ];
  for (const row of cases) {
    const flags = computeStockFlags({ ...row, productThreshold: 6 }, tenant, now);
    const s = normalizeStock(
      { lowStockThreshold: 6 },
      [{ ...row, warehouse: { _id: 'w' }, size: { _id: 's' } }],
      [],
      now,
      tenant,
    ).stock[0];
    const fromNotifications = stockLevel(s.onHand, s.onHand - s.available, s.threshold);
    assert.equal(fromNotifications, flags.status, JSON.stringify(row));
  }
});

test('computeStockFlags reports the minimum it used', () => {
  const f = computeStockFlags({ currentQuantity: 7, minStockLevel: 8 }, { lowStockThreshold: 4 }, now);
  assert.equal(f.status, 'low_stock');
  assert.equal(f.lowStockThreshold, 8);
  assert.equal(f.minimumSource, 'line');
});
