// Location views (POS catalogue, sub-product list/detail with ?warehouseId=)
// must show what can actually be sold: on-hand minus reserved, never below 0.
const test = require('node:test');
const assert = require('node:assert/strict');
const { availableQty, warehouseAvailabilityMap } = require('../services/warehouseStock.helpers');

test('availableQty subtracts reserved units and never goes negative', () => {
  assert.equal(availableQty({ currentQuantity: 50, reservedQuantity: 15 }), 35);
  assert.equal(availableQty({ currentQuantity: 10 }), 10);
  assert.equal(availableQty({ currentQuantity: 5, reservedQuantity: 9 }), 0);
  assert.equal(availableQty({}), 0);
  assert.equal(availableQty(null), 0);
});

test('warehouseAvailabilityMap groups available units by sub-product and size', () => {
  const map = warehouseAvailabilityMap([
    { subProduct: 'sp1', size: 'a', currentQuantity: 50, reservedQuantity: 15 },
    { subProduct: 'sp1', size: 'b', currentQuantity: 4 },
    { subProduct: 'sp2', size: 'c', currentQuantity: 2, reservedQuantity: 7 },
  ]);
  assert.equal(map.get('sp1').get('a'), 35);
  assert.equal(map.get('sp1').get('b'), 4);
  assert.equal(map.get('sp2').get('c'), 0);
  assert.equal(map.get('missing'), undefined);
});
