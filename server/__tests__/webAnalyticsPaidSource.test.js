// Paid Google clicks were stored as source:'google', indistinguishable from
// organic search. Any spend report grouped by source therefore credited paid
// campaigns with free organic traffic.

const test   = require('node:test');
const assert = require('node:assert');

const { classifySource } = require('../services/attribution.helpers');
const WebAnalytics = require('../models/WebAnalytics');

test('a Google click id means paid, whatever the referrer says', () => {
  assert.equal(classifySource({ clickId: 'ABC', utmMedium: '', referrer: 'https://www.google.com/' }), 'google_paid');
});

test('utm_medium=cpc means paid even without a click id', () => {
  assert.equal(classifySource({ clickId: '', utmMedium: 'cpc', referrer: '' }), 'google_paid');
  assert.equal(classifySource({ clickId: '', utmMedium: 'ppc', referrer: '' }), 'google_paid');
  assert.equal(classifySource({ clickId: '', utmMedium: 'paid', referrer: '' }), 'google_paid');
});

test('a Google referrer with no paid marker is organic', () => {
  assert.equal(classifySource({ clickId: '', utmMedium: 'organic', referrer: 'https://www.google.com/' }), 'google');
  assert.equal(classifySource({ clickId: '', utmMedium: '', referrer: 'https://www.google.com/search' }), 'google');
});

test('no referrer and no markers is direct', () => {
  assert.equal(classifySource({ clickId: '', utmMedium: '', referrer: '' }), 'direct');
});

test('an unrecognised referrer is referral', () => {
  assert.equal(classifySource({ clickId: '', utmMedium: '', referrer: 'https://someblog.example/post' }), 'referral');
});

test('classifySource never returns a value the schema would reject', () => {
  const allowed = WebAnalytics.schema.path('source').enumValues;
  const cases = [
    { clickId: 'A', utmMedium: '', referrer: '' },
    { clickId: '', utmMedium: 'cpc', referrer: '' },
    { clickId: '', utmMedium: '', referrer: 'https://www.google.com/' },
    { clickId: '', utmMedium: '', referrer: '' },
    { clickId: '', utmMedium: '', referrer: 'https://x.example/' },
    { clickId: '', utmMedium: '', referrer: 'https://www.facebook.com/' },
  ];
  for (const c of cases) {
    assert.ok(allowed.includes(classifySource(c)), `${classifySource(c)} not in enum`);
  }
});

test('google_paid is a permitted source value', () => {
  assert.ok(WebAnalytics.schema.path('source').enumValues.includes('google_paid'));
});
