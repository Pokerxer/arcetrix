// Click IDs arrive from a query string a stranger controls, are persisted to
// our database, and are later sent to the Google Ads API. Everything about
// them is validated here, and this module is pure so that it can be.

const test   = require('node:test');
const assert = require('node:assert');

const {
  normaliseClickId,
  pickClickId,
  CLICK_ID_WINDOW_DAYS,
} = require('../services/attribution.helpers');

const NOW = new Date('2026-09-03T12:00:00.000Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

test('normaliseClickId accepts a realistic gclid', () => {
  assert.equal(normaliseClickId('  Cj0KCQjw_abc-123_XYZ  '), 'Cj0KCQjw_abc-123_XYZ');
});

test('normaliseClickId rejects junk and hostile input', () => {
  assert.equal(normaliseClickId(''), null);
  assert.equal(normaliseClickId(null), null);
  assert.equal(normaliseClickId(undefined), null);
  assert.equal(normaliseClickId(12345), null);
  assert.equal(normaliseClickId({ toString: () => 'abc' }), null);
  assert.equal(normaliseClickId('has spaces'), null);
  assert.equal(normaliseClickId('<script>alert(1)</script>'), null);
  assert.equal(normaliseClickId('a'.repeat(513)), null, 'over-long id must be rejected');
  assert.equal(normaliseClickId('a'.repeat(512)), 'a'.repeat(512), '512 is the boundary and is allowed');
});

test('a click id in the query beats a stored one (last click wins)', () => {
  const got = pickClickId({
    query:  { gclid: 'NEW' },
    stored: { gclid: 'OLD', capturedAt: daysAgo(1).toISOString() },
    now: NOW,
  });
  assert.equal(got.value, 'NEW');
  assert.equal(got.type, 'gclid');
  assert.equal(got.capturedAt.getTime(), NOW.getTime());
});

test('a stored click id survives when the query has none', () => {
  const got = pickClickId({
    query:  {},
    stored: { gclid: 'OLD', capturedAt: daysAgo(10).toISOString() },
    now: NOW,
  });
  assert.equal(got.value, 'OLD');
  assert.equal(got.capturedAt.getTime(), daysAgo(10).getTime(), 'original capture time is preserved');
});

test('a stored click id past the 90-day window is dropped', () => {
  assert.equal(pickClickId({
    query:  {},
    stored: { gclid: 'STALE', capturedAt: daysAgo(91).toISOString() },
    now: NOW,
  }), null);
});

test('a stored click id with no or unparseable capturedAt is dropped', () => {
  assert.equal(pickClickId({ query: {}, stored: { gclid: 'X' }, now: NOW }), null);
  assert.equal(pickClickId({ query: {}, stored: { gclid: 'X', capturedAt: 'not-a-date' }, now: NOW }), null);
});

test('gclid is preferred over wbraid and gbraid within the same source', () => {
  const got = pickClickId({
    query: { gclid: 'G', wbraid: 'W', gbraid: 'B' },
    stored: {},
    now: NOW,
  });
  assert.equal(got.value, 'G');
  assert.equal(got.type, 'gclid');
});

test('wbraid is used when gclid is absent, gbraid when both are absent', () => {
  assert.equal(pickClickId({ query: { wbraid: 'W', gbraid: 'B' }, stored: {}, now: NOW }).type, 'wbraid');
  assert.equal(pickClickId({ query: { gbraid: 'B' }, stored: {}, now: NOW }).type, 'gbraid');
});

test('an invalid query click id does not shadow a valid stored one', () => {
  const got = pickClickId({
    query:  { gclid: 'bad value!' },
    stored: { gclid: 'GOOD', capturedAt: daysAgo(2).toISOString() },
    now: NOW,
  });
  assert.equal(got.value, 'GOOD');
});

test('returns null when there is nothing anywhere', () => {
  assert.equal(pickClickId({ query: {}, stored: {}, now: NOW }), null);
  assert.equal(pickClickId({ query: null, stored: null, now: NOW }), null);
});

test('the window is 90 days', () => {
  assert.equal(CLICK_ID_WINDOW_DAYS, 90);
});
