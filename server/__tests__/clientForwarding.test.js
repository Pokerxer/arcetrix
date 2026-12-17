// The admin dashboard signs in server-side (NextAuth), so it forwards the
// browser's user-agent/IP. The API must believe those headers ONLY with the
// shared AUTH_CLIENT_FORWARD_SECRET, and fall back to the request's own values
// otherwise (utils/clientContext.js). No database: services are mocked.

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { getClientContext, MAX_UA } = require('../utils/clientContext');
const userService = require('../services/user.service');
const mfaService = require('../services/mfa.service');
const userController = require('../controllers/user.controller');
const mfaController = require('../controllers/mfa.controller');

const SECRET = 'forward-secret-0123456789abcdefghijklmnop';
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function fakeReq(headers = {}, extra = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { ip: '10.0.0.5', headers: lower, get: (name) => lower[name.toLowerCase()], ...extra };
}
const forwarded = (extra = {}) => ({
  'User-Agent': 'node',
  'x-client-forward-secret': SECRET,
  'x-client-user-agent': CHROME,
  'x-client-ip': '102.89.34.10',
  ...extra,
});

function withSecret(t, value) {
  const before = process.env.AUTH_CLIENT_FORWARD_SECRET;
  if (value === undefined) delete process.env.AUTH_CLIENT_FORWARD_SECRET;
  else process.env.AUTH_CLIENT_FORWARD_SECRET = value;
  t.after(() => {
    if (before === undefined) delete process.env.AUTH_CLIENT_FORWARD_SECRET;
    else process.env.AUTH_CLIENT_FORWARD_SECRET = before;
  });
}

function mockRes() {
  const res = {};
  res.status = (code) => { res._status = code; return res; };
  res.json = (body) => { res._body = body; return res; };
  res.cookie = () => res;
  res.set = () => res;
  return res;
}
async function run(handler, req) {
  const res = mockRes();
  let error;
  await handler(req, res, (err) => { error = err; });
  return { res, error };
}

// ── utils/clientContext ──────────────────────────────────────────────────────

test('forwarded browser UA/IP are used with the correct shared secret', (t) => {
  withSecret(t, SECRET);
  const ctx = getClientContext(fakeReq(forwarded()));
  assert.deepEqual(ctx, { ipAddress: '102.89.34.10', userAgent: CHROME, forwarded: true });
});

test('spoofed forwarding headers are ignored: no secret, wrong secret, or wrong length', (t) => {
  withSecret(t, SECRET);
  for (const secret of [undefined, '', 'wrong', `${SECRET}x`, SECRET.slice(0, -1)]) {
    const headers = forwarded({ 'x-client-forward-secret': secret });
    if (secret === undefined) delete headers['x-client-forward-secret'];
    const ctx = getClientContext(fakeReq(headers));
    assert.deepEqual(ctx, { ipAddress: '10.0.0.5', userAgent: 'node', forwarded: false }, `secret=${secret}`);
  }
});

test('forwarding is off when the API has no secret or a short one, even if the caller "matches"', (t) => {
  withSecret(t, undefined);
  assert.equal(getClientContext(fakeReq(forwarded({ 'x-client-forward-secret': '' }))).forwarded, false);
  withSecret(t, 'short');
  assert.equal(getClientContext(fakeReq(forwarded({ 'x-client-forward-secret': 'short' }))).forwarded, false);
});

test('forwarded values are capped and cleaned; junk IPs fall back to the request IP', (t) => {
  withSecret(t, SECRET);
  const long = getClientContext(fakeReq(forwarded({ 'x-client-user-agent': `A${'b'.repeat(2000)}\u0000\n` })));
  assert.equal(long.userAgent.length, MAX_UA);
  assert.match(long.userAgent, /^[\x20-\x7E]+$/);

  for (const ip of ['1.2.3.4, 5.6.7.8', 'not-an-ip', '<script>', '999.1.1.1', '']) {
    assert.equal(getClientContext(fakeReq(forwarded({ 'x-client-ip': ip }))).ipAddress, '10.0.0.5', ip);
  }
  assert.equal(getClientContext(fakeReq(forwarded({ 'x-client-ip': '::ffff:41.58.1.2' }))).ipAddress, '41.58.1.2');
  assert.equal(getClientContext(fakeReq(forwarded({ 'x-client-ip': '2c0f:2a80::1' }))).ipAddress, '2c0f:2a80::1');
  // An empty forwarded UA keeps the request's own UA rather than blanking it.
  assert.equal(getClientContext(fakeReq(forwarded({ 'x-client-user-agent': '\u0000' }))).userAgent, 'node');
});

// ── Controllers pass the context to the three sign-in paths ──────────────────

test('login stores the forwarded browser values only when trusted', async (t) => {
  withSecret(t, SECRET);
  const login = t.mock.method(userService, 'loginUser', async () => ({ mfaRequired: true }));

  await run(userController.loginUser, fakeReq(forwarded(), { body: { email: 'a@b.co', password: 'x' } }));
  assert.equal(login.mock.calls[0].arguments[2].userAgent, CHROME);
  assert.equal(login.mock.calls[0].arguments[2].ipAddress, '102.89.34.10');

  await run(userController.loginUser, fakeReq(forwarded({ 'x-client-forward-secret': 'guess' }), { body: { email: 'a@b.co', password: 'x' } }));
  assert.equal(login.mock.calls[1].arguments[2].userAgent, 'node');
  assert.equal(login.mock.calls[1].arguments[2].ipAddress, '10.0.0.5');
});

test('token refresh passes the trusted context (never the raw request) to the service', async (t) => {
  withSecret(t, SECRET);
  const refresh = t.mock.method(userService, 'refreshAuthToken', async () => ({}));
  await run(userController.refreshAuthToken, fakeReq(forwarded(), { body: { refreshToken: 'r' }, cookies: {} }));
  assert.equal(refresh.mock.calls[0].arguments[1].userAgent, CHROME);
  assert.equal(refresh.mock.calls[0].arguments[1].ipAddress, '102.89.34.10');

  await run(userController.refreshAuthToken, fakeReq(forwarded({ 'x-client-forward-secret': 'nope' }), { body: { refreshToken: 'r' }, cookies: {} }));
  assert.equal(refresh.mock.calls[1].arguments[1].userAgent, 'node');
});

test('MFA completion stores the forwarded values only when trusted', async (t) => {
  withSecret(t, SECRET);
  t.mock.method(mfaService, 'verifyLoginMfa', async () => ({ ok: true }));
  t.mock.method(mfaService, 'generateMfaVerifiedToken', () => 'mfa');
  const complete = t.mock.method(userService, 'completeMfaLogin', async () => ({}));
  const pendingMfaToken = jwt.sign({ type: 'pending_mfa', userId: 'u1' }, process.env.JWT_SECRET, { expiresIn: '5m' });

  await run(mfaController.verifyLoginMfa, fakeReq(forwarded(), { body: { pendingMfaToken, code: '123456' } }));
  assert.equal(complete.mock.calls[0].arguments[1].userAgent, CHROME);
  assert.equal(complete.mock.calls[0].arguments[1].ipAddress, '102.89.34.10');

  const spoof = forwarded();
  delete spoof['x-client-forward-secret'];
  await run(mfaController.verifyLoginMfa, fakeReq(spoof, { body: { pendingMfaToken, code: '123456' } }));
  assert.equal(complete.mock.calls[1].arguments[1].userAgent, 'node');
  assert.equal(complete.mock.calls[1].arguments[1].ipAddress, '10.0.0.5');
});
