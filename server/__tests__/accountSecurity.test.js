// Own sessions, instant revocation (User.tokenVersion), MFA backup-code
// regeneration and security activity (services/accountSecurity.service.js).
// No database: Mongoose statics are mocked. Contract in
// docs/superpowers/specs/RESUME-core-user-account.md.

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AuditLog = require('../models/AuditLog');
const security = require('../services/accountSecurity.service');
const { protect, tokenVersionMatches } = require('../middleware/auth.middleware');
const userService = require('../services/user.service');
const userController = require('../controllers/user.controller');
const mfaController = require('../controllers/mfa.controller');

const oid = () => new mongoose.Types.ObjectId();

function chain(result) {
  const q = { populate: () => q, select: () => q, sort: () => q, limit: () => q, lean: async () => result };
  return q;
}
function mockRes() {
  const res = { headers: {}, cookies: [] };
  res.status = (code) => { res._status = code; return res; };
  res.json = (body) => { res._body = body; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.cookie = (name) => { res.cookies.push(name); return res; };
  res.clearCookie = (name) => { res.cookies.push(`clear:${name}`); return res; };
  return res;
}
async function run(handler, req) {
  const res = mockRes();
  let error;
  await handler({ get: () => 'UA', ip: '10.0.0.7', ...req }, res, (err) => { error = err; });
  return { res, error };
}
const sign = (payload) => jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });

// ── Instant revocation in protect ────────────────────────────────────────────

async function protectWith(t, token, tokenVersion) {
  const user = { _id: oid(), role: 'tenant_owner', tenant: oid(), status: 'active', tokenVersion };
  t.mock.method(User, 'findById', () => chain(user));
  const req = { headers: { authorization: `Bearer ${token}` }, cookies: {} };
  let error = null;
  await protect(req, {}, (err) => { error = err || null; });
  return { req, error };
}

test('legacy tokens without tv stay valid while tokenVersion is 0 (no mass logout on deploy)', async (t) => {
  const { error, req } = await protectWith(t, sign({ userId: String(oid()) }), 0);
  assert.equal(error, null);
  assert.ok(req.user);
  const missingField = await protectWith(t, sign({ userId: String(oid()) }), undefined);
  assert.equal(missingField.error, null, 'users saved before the field existed count as 0');
});

test('legacy tokens die once tokenVersion moves; mismatched tv is a 401 TOKEN_REVOKED', async (t) => {
  let r = await protectWith(t, sign({ userId: String(oid()) }), 1);
  assert.equal(r.error?.statusCode, 401);
  assert.equal(r.error?.code, 'TOKEN_REVOKED');
  r = await protectWith(t, sign({ userId: String(oid()), tv: 2 }), 3);
  assert.equal(r.error?.code, 'TOKEN_REVOKED');
  r = await protectWith(t, sign({ userId: String(oid()), tv: 3 }), 3);
  assert.equal(r.error, null);
  assert.equal(tokenVersionMatches({ tv: 0 }, {}), true);
  assert.equal(tokenVersionMatches({ tv: '0' }, { tokenVersion: 0 }), false, 'type-strict');
});

test('refresh rotation keeps the session id and mints tv + sid into the access token', async (t) => {
  const user = { _id: oid(), role: 'tenant_owner', status: 'active', tenant: oid(), tokenVersion: 4, email: 'a@b.test' };
  t.mock.method(User, 'findById', () => ({ populate: async () => user }));
  const jti = crypto.randomUUID();
  const refresh = jwt.sign({ userId: String(user._id), type: 'refresh', jti }, process.env.JWT_SECRET, { expiresIn: '1d' });
  t.mock.method(RefreshToken, 'findActive', async () => ({
    jti, sessionId: 'session-1', tokenHash: crypto.createHash('sha256').update(refresh).digest('hex'),
  }));
  const stored = t.mock.method(RefreshToken, 'store', async () => ({}));
  t.mock.method(RefreshToken, 'markRotated', async () => ({}));
  const out = await userService.refreshAuthToken(refresh, { userAgent: 'UA', ipAddress: '1.2.3.4' });
  const access = jwt.decode(out.token);
  assert.equal(access.tv, 4);
  assert.equal(access.sid, 'session-1');
  assert.equal(stored.mock.calls[0].arguments[0].sessionId, 'session-1');
  assert.equal(stored.mock.calls[0].arguments[0].userAgent, 'UA');
  assert.equal(stored.mock.calls[0].arguments[0].ipAddress, '1.2.3.4');
});

test('RefreshToken.store defaults sessionId to the jti and stamps lastUsedAt', async (t) => {
  const create = t.mock.method(RefreshToken, 'create', async (doc) => doc);
  await RefreshToken.store({ jti: 'j1', tokenHash: 'h', userId: oid(), expiresAt: new Date(Date.now() + 1e6), userAgent: 'x'.repeat(900) });
  const doc = create.mock.calls[0].arguments[0];
  assert.equal(doc.sessionId, 'j1');
  assert.ok(doc.lastUsedAt instanceof Date);
  assert.equal(doc.userAgent.length, 512);
});

// ── Sessions ─────────────────────────────────────────────────────────────────

test('GET /me/sessions lists only the caller\'s active sessions, masks IPs and marks current only by sid', async (t) => {
  const me = { _id: oid(), role: 'tenant_owner' };
  let filter;
  t.mock.method(RefreshToken, 'find', (f) => { filter = f; return chain([
    { _id: oid(), jti: 'a', sessionId: 's1', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120 Safari/537', ipAddress: '102.89.4.77', issuedAt: new Date() },
    { _id: oid(), jti: 'legacy', userAgent: 'Mozilla/5.0 (iPhone) Safari/604', ipAddress: '::ffff:41.58.1.2', issuedAt: new Date() },
  ]); });
  const out = await security.listSessions(me, { sid: 's1' });
  assert.equal(String(filter.user), String(me._id));
  assert.equal(filter.revokedAt, null);
  assert.ok(filter.expiresAt.$gt instanceof Date);
  assert.deepEqual(out.sessions.map((s) => s.current), [true, false]);
  assert.equal(out.sessions[0].device, 'Chrome on macOS');
  assert.equal(out.sessions[0].ipAddress, '102.89.4.x');
  assert.equal(out.sessions[1].ipAddress, '41.58.1.x');
  assert.equal(out.sessions[1].device, 'Safari on iOS');
  assert.ok(out.sessions.every((s) => !('jti' in s) && !('tokenHash' in s)), 'no token material');
  const legacy = await security.listSessions(me, {});
  assert.equal(legacy.currentIdentified, false, 'a legacy token never guesses');
});

test('DELETE /me/sessions/:id is scoped to the caller: another user\'s session is a 404', async (t) => {
  const me = { _id: oid(), role: 'tenant_owner' };
  let filter;
  t.mock.method(RefreshToken, 'findOneAndUpdate', (f) => { filter = f; return chain(null); });
  t.mock.method(AuditLog, 'create', async () => ({}));
  const r = await run(userController.revokeMySession, { user: me, params: { id: String(oid()) }, tokenPayload: {} });
  assert.equal(r.error?.statusCode, 404);
  assert.equal(String(filter.user), String(me._id), 'user id is part of the match');
  const bad = await run(userController.revokeMySession, { user: me, params: { id: '{"$ne":1}' } });
  assert.equal(bad.error?.statusCode, 404);
});

test('DELETE /me/sessions/:id revokes the caller\'s own session and records it', async (t) => {
  const me = { _id: oid(), role: 'tenant_owner' };
  const update = t.mock.method(RefreshToken, 'findOneAndUpdate', () => chain({ sessionId: 's2', userAgent: 'Firefox/120 Windows' }));
  const audit = t.mock.method(AuditLog, 'create', async () => ({}));
  const r = await run(userController.revokeMySession, { user: me, params: { id: String(oid()) }, tokenPayload: { sid: 's1' } });
  assert.equal(r.error, undefined);
  assert.deepEqual(r.res._body.data, { revoked: true, current: false });
  assert.equal(update.mock.calls[0].arguments[1].$set.revokeReason, 'user_revoke');
  assert.equal(audit.mock.calls[0].arguments[0].action, 'ACCOUNT_SESSION_REVOKED');
  assert.equal(r.res.headers['Cache-Control'], 'private, no-store');
});

test('revoke-others keeps the current sign-in, revokes the rest and bumps tokenVersion', async (t) => {
  const me = { _id: oid(), role: 'tenant_owner' };
  const many = t.mock.method(RefreshToken, 'updateMany', async () => ({ modifiedCount: 3 }));
  const bump = t.mock.method(User, 'findOneAndUpdate', () => chain({ tokenVersion: 2 }));
  t.mock.method(AuditLog, 'create', async () => ({}));
  const out = await security.revokeOtherSessions(me, { tokenPayload: { sid: 's1' } });
  assert.deepEqual(out, { revokedCount: 3, keptCurrent: true });
  const [filter, update] = many.mock.calls[0].arguments;
  assert.equal(String(filter.user), String(me._id));
  assert.deepEqual(filter.$nor, [{ sessionId: 's1' }, { jti: 's1' }]);
  assert.equal(update.$set.revokeReason, 'revoke_others');
  assert.deepEqual(bump.mock.calls[0].arguments[1], { $inc: { tokenVersion: 1 } });
  const legacy = await security.revokeOtherSessions(me, { tokenPayload: {} });
  assert.equal(legacy.keptCurrent, false, 'without sid every session is revoked, and the client is told');
  assert.equal(many.mock.calls[1].arguments[0].$nor, undefined);
});

test('logout bumps tokenVersion and never revokes someone else\'s refresh token', async (t) => {
  const me = { _id: oid(), role: 'tenant_owner' };
  const revoke = t.mock.method(RefreshToken, 'revoke', async () => ({}));
  const bump = t.mock.method(User, 'findOneAndUpdate', () => chain({ tokenVersion: 1 }));
  t.mock.method(AuditLog, 'create', async () => ({}));
  const foreign = jwt.sign({ userId: String(oid()), type: 'refresh', jti: 'x' }, process.env.JWT_SECRET);
  let r = await run(userController.logoutUser, { user: me, body: { refreshToken: foreign }, cookies: {} });
  assert.equal(r.error, undefined);
  assert.equal(revoke.mock.callCount(), 0);
  const own = jwt.sign({ userId: String(me._id), type: 'refresh', jti: 'mine' }, process.env.JWT_SECRET);
  r = await run(userController.logoutUser, { user: me, body: { refreshToken: own }, cookies: {} });
  assert.equal(revoke.mock.calls[0].arguments[0], 'mine');
  assert.equal(bump.mock.callCount(), 2);
});

test('MFA turned on bumps tokenVersion (current device refreshes once)', async (t) => {
  const mfaService = require('../services/mfa.service');
  t.mock.method(mfaService, 'verifyMfaSetup', async () => ({ backupCodes: ['A'] }));
  const bump = t.mock.method(User, 'findOneAndUpdate', () => chain({ tokenVersion: 1 }));
  const audit = t.mock.method(AuditLog, 'create', async () => ({}));
  const r = await run(mfaController.verifyMfaSetup, { user: { _id: oid(), role: 'tenant_owner' }, body: { code: '123456' } });
  assert.equal(r.error, undefined);
  assert.equal(bump.mock.callCount(), 1);
  assert.equal(audit.mock.calls[0].arguments[0].action, 'ACCOUNT_MFA_ENABLED');
});

// ── Backup codes ─────────────────────────────────────────────────────────────

test('POST /mfa/backup-codes needs MFA on and the current password; codes shown once', async (t) => {
  const hash = await bcrypt.hash('Old!Pass1', 4);
  const doc = new User({ email: 'a@b.test', firstName: 'A', passwordHash: hash });
  doc.save = async () => doc;
  t.mock.method(User, 'findById', () => ({ select: async () => doc }));
  const write = t.mock.method(User, 'findOneAndUpdate', () => chain({ _id: doc._id }));
  t.mock.method(AuditLog, 'create', async () => ({}));
  const me = { _id: doc._id, role: 'tenant_owner', mfaEnabled: true };

  let r = await run(mfaController.regenerateBackupCodes, { user: { ...me, mfaEnabled: false }, body: { currentPassword: 'Old!Pass1' } });
  assert.equal(r.error ? r.error.statusCode : r.res._status, 400, 'MFA off');
  r = await run(mfaController.regenerateBackupCodes, { user: me, body: {} });
  assert.equal(r.error?.statusCode, 400, 'password required');
  r = await run(mfaController.regenerateBackupCodes, { user: me, body: { currentPassword: 'Wrong!Pass1' } });
  assert.equal(r.error?.statusCode, 400);
  assert.equal(doc.failedLoginAttempts, 1, 'wrong guess counts toward lockout');
  assert.equal(write.mock.callCount(), 0);

  r = await run(mfaController.regenerateBackupCodes, { user: me, body: { currentPassword: 'Old!Pass1' } });
  assert.equal(r.error, undefined);
  const { backupCodes, remaining } = r.res._body.data;
  assert.equal(backupCodes.length, 8);
  assert.equal(remaining, 8);
  assert.ok(backupCodes.every((c) => /^[0-9A-F]{8}$/.test(c)));
  const [filter, update] = write.mock.calls[0].arguments;
  assert.equal(String(filter._id), String(me._id));
  assert.equal(filter.mfaEnabled, true);
  // Stored as keyed hashes, never the codes shown to the user.
  const { hashBackupCode } = require('../services/mfaSecrets');
  assert.deepEqual(update.$set.mfaBackupCodes, backupCodes.map(hashBackupCode));
  assert.ok(update.$set.mfaBackupCodes.every((c) => !backupCodes.includes(c)));
  assert.equal(r.res.headers['Cache-Control'], 'private, no-store');
});

// ── Security activity ────────────────────────────────────────────────────────

test('GET /me/security-activity reads only the caller\'s own security events', async (t) => {
  const me = { _id: oid(), role: 'tenant_owner' };
  let filter;
  t.mock.method(AuditLog, 'find', (f) => { filter = f; return chain([
    { _id: oid(), action: 'ACCOUNT_SIGN_IN_FAILED', result: 'failure', ipAddress: '1.2.3.4', userAgent: 'Chrome/1 Windows', timestamp: new Date() },
  ]); });
  const r = await run(userController.getMySecurityActivity, { user: me, query: {} });
  assert.equal(r.error, undefined);
  assert.equal(String(filter.actorUserId), String(me._id));
  assert.ok(filter.action.$in.includes('ACCOUNT_PASSWORD_CHANGED'));
  const [event] = r.res._body.data.events;
  assert.equal(event.label, 'Failed sign-in (wrong password)');
  assert.equal(event.ipAddress, '1.2.3.x');
  assert.equal(event.result, 'failure');
  for (const limit of ['0', '51', 'abc', ['1']]) {
    const bad = await run(userController.getMySecurityActivity, { user: me, query: { limit } });
    assert.equal(bad.error?.statusCode, 400, String(limit));
  }
});

test('recordSecurityEvent never throws (audit failure must not fail a sign-in)', async (t) => {
  t.mock.method(AuditLog, 'create', async () => { throw new Error('db down'); });
  t.mock.method(console, 'error', () => {});
  await security.recordSecurityEvent({ _id: oid(), role: 'customer' }, 'ACCOUNT_SIGN_IN');
  await security.recordSecurityEvent(null, 'ACCOUNT_SIGN_IN');
});

test('maskIp and deviceLabel never return the full address', () => {
  assert.equal(security.maskIp('2001:db8:85a3:0:0:8a2e:370:7334'), '2001:db8:85a3:…');
  assert.equal(security.maskIp(''), null);
  assert.equal(security.maskIp('not-an-ip'), null);
  assert.equal(security.maskIp('::1'), 'this server (local)');
  assert.equal(security.maskIp('::ffff:127.0.0.1'), 'this server (local)');
  assert.equal(security.maskIp('fe80::1'), 'fe80:…');
  assert.equal(security.deviceLabel(undefined), 'Unknown device');
  assert.equal(security.deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537 Edg/120'), 'Edge on Windows');
});
