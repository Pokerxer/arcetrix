'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { csrfProtection } = require('../middleware/csrf.middleware');

const session = { dh_access: 'session-fixture', dh_csrf: 'csrf-fixture' };

function verify(path, { method = 'POST', cookies = session, headers = {} } = {}) {
  let called = false;
  csrfProtection({ method, originalUrl: path, cookies, headers }, {}, () => { called = true; });
  assert.equal(called, true);
}

test('cookie-authenticated POS writes require the matching CSRF token', () => {
  for (const path of ['/api/pos/settings', '/api/pos-combos']) {
    assert.throws(() => verify(path), { statusCode: 401 });
    assert.throws(() => verify(path, { headers: { 'x-csrf-token': 'different' } }), { statusCode: 401 });
    verify(path, { headers: { 'x-csrf-token': 'csrf-fixture' } });
    verify(path, { headers: { authorization: 'Bearer test-token' } });
    verify(path, { method: 'GET' });
  }
});

test('public POS login and analytics beacons work with a stale browser session', () => {
  for (const path of [
    '/api/pos/auth/pin-login', '/api/pos/auth/staff-login', '/api/analytics/track',
    '/api/analytics/track/duration?source=test', '/api/analytics/track/conversion/',
  ]) verify(path);
  assert.throws(() => verify('/api/analytics/track-other'), { statusCode: 401 });
  verify('/api/analytics/track/duration', { method: 'PATCH' });
});
