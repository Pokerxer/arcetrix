import test from 'node:test';
import assert from 'node:assert/strict';
import { tasteTags, sameDayDeliveryOpen } from './card-extras.ts';

test('taste tags take the first two flavour notes as readable labels', () => {
  assert.deepEqual(tasteTags(['stone_fruit', 'fruity', 'apricot']), ['Stone fruit', 'Fruity']);
});

test('taste tags skip blanks and duplicates and tolerate missing data', () => {
  assert.deepEqual(tasteTags(['', 'honey', 'Honey', 'oak']), ['Honey', 'Oak']);
  assert.deepEqual(tasteTags(undefined), []);
  assert.deepEqual(tasteTags('fruity'), []);
});

const abuja = { lat: 9.0765, lon: 7.3986 };
const lagos = { lat: 6.5244, lon: 3.3792 };
// 10:00 and 13:00 in Lagos (UTC+1, no DST).
const morning = new Date('2026-12-01T09:00:00Z');
const afternoon = new Date('2026-12-01T12:00:00Z');

test('same-day is open before noon Lagos time for in-stock items in the FCT or with no location', () => {
  assert.equal(sameDayDeliveryOpen({ now: morning, inStock: true, location: abuja }), true);
  assert.equal(sameDayDeliveryOpen({ now: morning, inStock: true, location: null }), true);
});

test('same-day is closed from noon, when out of stock, or outside the FCT', () => {
  assert.equal(sameDayDeliveryOpen({ now: afternoon, inStock: true, location: abuja }), false);
  assert.equal(sameDayDeliveryOpen({ now: new Date('2026-12-01T11:00:00Z'), inStock: true, location: null }), false);
  assert.equal(sameDayDeliveryOpen({ now: morning, inStock: false, location: abuja }), false);
  assert.equal(sameDayDeliveryOpen({ now: morning, inStock: true, location: lagos }), false);
});
