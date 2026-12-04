// ?minPrice= / ?maxPrice= on the public product search. Website prices are
// computed per tenant in JS (markup/commission, platform markup, sales), so
// they cannot be matched inside the Mongo page window. Before 2026-12-03 the
// filter ran over ONE page after $skip/$limit: `maxPrice=25000` still reported
// 936 results / 39 pages and served part-empty pages. The search now prices
// the whole sorted match, filters, THEN takes the page — these helpers.
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parsePriceBound,
  priceRangeMatches,
  paginateByPrice,
  pickInRangeSize,
  orderOffersForPriceBound,
} = require('../services/product.service');

test('price bounds: numbers and numeric strings parse; blank or junk means no bound', () => {
  assert.equal(parsePriceBound('25000'), 25000);
  assert.equal(parsePriceBound(1500.5), 1500.5);
  assert.equal(parsePriceBound('0'), 0);
  for (const none of [undefined, null, '', '  ', 'abc', 'NaN', 'Infinity']) {
    assert.equal(parsePriceBound(none), undefined, String(none));
  }
});

test('a product matches when any of its prices falls inside the range', () => {
  const range = { min: 18000, max: 40000 };
  assert.equal(priceRangeMatches(range, { maxPrice: 25000 }), true, 'cheapest size is under the max');
  assert.equal(priceRangeMatches(range, { maxPrice: 17999 }), false, 'every size is above the max');
  assert.equal(priceRangeMatches(range, { minPrice: 40000 }), true, 'dearest size reaches the min');
  assert.equal(priceRangeMatches(range, { minPrice: 40001 }), false, 'every size is below the min');
  assert.equal(priceRangeMatches(range, {}), true, 'no bounds keeps everything');
  assert.equal(priceRangeMatches(range, { minPrice: 18000, maxPrice: 18000 }), true, 'bounds are inclusive');
});

const items = Array.from({ length: 10 }, (_, i) => ({ id: i, range: { min: (i + 1) * 5000, max: (i + 1) * 5000 } }));
const rangeOf = item => item.range;

test('filters the whole list before paging, so totals and every page reflect the range', () => {
  // 5k..50k; under 25k → ids 0..4 (5 items)
  const first = paginateByPrice(items, { maxPrice: 25000, page: 1, limit: 2, rangeOf });
  assert.equal(first.totalResults, 5);
  assert.deepEqual(first.items.map(i => i.id), [0, 1]);
  const last = paginateByPrice(items, { maxPrice: 25000, page: 3, limit: 2, rangeOf });
  assert.deepEqual(last.items.map(i => i.id), [4]);
  assert.deepEqual(paginateByPrice(items, { maxPrice: 25000, page: 4, limit: 2, rangeOf }).items, []);
});

test('keeps the incoming (sorted) order and combines both bounds', () => {
  const reversed = [...items].reverse();
  const out = paginateByPrice(reversed, { minPrice: 15000, maxPrice: 30000, page: 1, limit: 10, rangeOf });
  assert.deepEqual(out.items.map(i => i.id), [5, 4, 3, 2]);
  assert.equal(out.totalResults, 4);
});

test('pickInRangeSize: null without a bound (card unchanged)', () => {
  const sps = [{ _id: 'a', sizes: [{ _id: 's1', size: '1L', pricing: { websitePrice: 27000 } }] }];
  assert.equal(pickInRangeSize(sps, {}), null);
});

test('pickInRangeSize: cheapest in-range size across offers (Campari 20cl, not 1L)', () => {
  const sps = [
    { _id: 'a', sizes: [
      { _id: 's1', size: '1L', pricing: { websitePrice: 27000 } },
      { _id: 's2', size: '20cl', pricing: { websitePrice: 7200 } },
    ] },
    { _id: 'b', sizes: [{ _id: 's3', size: '70cl', pricing: { websitePrice: 19000 } }] },
  ];
  assert.deepEqual(pickInRangeSize(sps, { maxPrice: 25000 }),
    { subProductId: 'a', sizeId: 's2', size: '20cl', websitePrice: 7200 });
  assert.deepEqual(pickInRangeSize(sps, { minPrice: 10000, maxPrice: 25000 }),
    { subProductId: 'b', sizeId: 's3', size: '70cl', websitePrice: 19000 });
  assert.equal(pickInRangeSize(sps, { minPrice: 30000 }), null);
});

test('orderOffersForPriceBound: no bound returns the same array', () => {
  const offers = [{ _id: 'a', sizes: [{ _id: 's1', pricing: { websitePrice: 27000 } }] }];
  assert.equal(orderOffersForPriceBound(offers, {}), offers);
});

test('orderOffersForPriceBound: card leads with the cheapest in-range size; out-of-range offers drop', () => {
  const size = (id, price) => ({ _id: id, size: id, pricing: { websitePrice: price } });
  const offers = [
    { _id: 'a', isOnSale: true, sizes: [size('a1L', 30000)] },
    { _id: 'b', sizes: [size('b1L', 27000), size('b70', 21000), size('b20', 7200)] },
    { _id: 'c', sizes: [size('c70', 19000)] },
  ];
  const out = orderOffersForPriceBound(offers, { maxPrice: 25000 });
  assert.deepEqual(out.map(o => o._id), ['b', 'c']);
  assert.deepEqual(out[0].sizes.map(s => s._id), ['b20', 'b1L', 'b70']);
  assert.deepEqual(offers[1].sizes.map(s => s._id), ['b1L', 'b70', 'b20'], 'input not mutated');
  const withMin = orderOffersForPriceBound(offers, { minPrice: 20000, maxPrice: 25000 });
  assert.deepEqual(withMin.map(o => o._id), ['b']);
  assert.equal(withMin[0].sizes[0]._id, 'b70');
});
