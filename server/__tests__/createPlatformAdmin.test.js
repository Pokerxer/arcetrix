// server/__tests__/createPlatformAdmin.test.js
//
// Pure decision logic for scripts/create-platform-admin.js:
//   - assertPasswordStrength mirrors services/user.service.js policy (>=8 chars,
//     upper + lower + digit + special). It is duplicated inline in the script on
//     purpose: pulling the script's only dependency into a shared util is a
//     service refactor, out of scope here.
//   - planAction decides create / update / refuse from DB lookups, so the
//     dangerous path (silently repurposing a tenant or customer account) is
//     pinned by a test rather than by review attention.
const test = require('node:test');
const assert = require('node:assert');

const { assertPasswordStrength, planAction } = require('../scripts/create-platform-admin');

test('assertPasswordStrength accepts the user.service.js policy password', () => {
  // Synthetic sample — never a real credential (real ones must not enter git history).
  assert.doesNotThrow(() => assertPasswordStrength('Str0ng!Pass1'));
});

test('assertPasswordStrength rejects empty, null and whitespace-only passwords', () => {
  assert.throws(() => assertPasswordStrength(''), /at least 8/i);
  assert.throws(() => assertPasswordStrength(null), /at least 8/i);
  assert.throws(() => assertPasswordStrength('        '), /upper/i);
});

test('assertPasswordStrength rejects short passwords', () => {
  assert.throws(() => assertPasswordStrength('Ab@1'), /at least 8/i);
});

test('assertPasswordStrength rejects missing character classes', () => {
  assert.throws(() => assertPasswordStrength('12345678'), /upper/i);
  assert.throws(() => assertPasswordStrength('abcdefgh'), /upper/i);
  assert.throws(() => assertPasswordStrength('Abcdefg1'), /special/i);
});

test('planAction creates when no user exists at all', () => {
  const plan = planAction({ platformUser: null, anyUser: null, promote: false });
  assert.equal(plan.mode, 'create');
});

test('planAction updates an existing platform user idempotently', () => {
  const plan = planAction({ platformUser: { _id: 'u1', role: 'super_admin' }, anyUser: null, promote: false });
  assert.equal(plan.mode, 'update');
});

test('planAction refuses an email held by a customer/tenant user without --promote', () => {
  const plan = planAction({ platformUser: null, anyUser: { _id: 'u2', role: 'customer', tenant: 't1' }, promote: false });
  assert.equal(plan.mode, 'refuse');
  assert.match(plan.reason, /--promote/);
});

test('planAction allows promotion of a customer/tenant user only with --promote', () => {
  const plan = planAction({ platformUser: null, anyUser: { _id: 'u2', role: 'customer', tenant: 't1' }, promote: true });
  assert.equal(plan.mode, 'update');
});

test('planAction pins the legacy-record boundary: customer with tenant:null matches the platform query', () => {
  // platformIdentity() is { $or: [{ role: { $ne: 'customer' } }, { tenant: null }] },
  // so a legacy customer with no tenant arrives as platformUser and takes the
  // update path WITHOUT --promote. This documents the actual boundary, not the
  // idealized one — if customerIdentity's legacy window ever closes, this test
  // fails and the refuse guard widens.
  const plan = planAction({ platformUser: { _id: 'u3', role: 'customer', tenant: null }, anyUser: null, promote: false });
  assert.equal(plan.mode, 'update');
});

test('planAction refuses to resurrect a soft-deleted account without --promote', () => {
  // user.service.js soft delete sets status:'deleted' + deletedAt. A plain
  // re-run that flipped status back to 'active' would resurrect a deleted
  // account while deletedAt still says otherwise — refuse instead.
  const plan = planAction({ platformUser: { _id: 'u4', role: 'super_admin' }, anyUser: null, promote: false, softDeleted: true });
  assert.equal(plan.mode, 'refuse');
  assert.match(plan.reason, /soft-deleted/);
});

test('planAction restores a soft-deleted account with --promote', () => {
  const plan = planAction({ platformUser: { _id: 'u4', role: 'super_admin' }, anyUser: null, promote: true, softDeleted: true });
  assert.equal(plan.mode, 'update');
});
