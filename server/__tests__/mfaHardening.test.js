// Two-factor hardening (2026-12-15): TOTP secret encrypted at rest, backup
// codes stored as keyed hashes, a TOTP code accepted once per time step (no
// replay), and atomic backup-code spending. Legacy plaintext values keep
// working. No database: User statics are mocked with a tiny in-memory row.

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');

const User = require('../models/User');
const mfa = require('../services/mfa.service');
const secrets = require('../services/mfaSecrets');

const oid = () => new mongoose.Types.ObjectId();
const PLAIN_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

// Independent RFC 6238 oracle (not the service's own code).
function codeAt(secret, ms = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(ms / 1000 / 30), 4);
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

function withEnv(t, name, value) {
  const before = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  t.after(() => { if (before === undefined) delete process.env[name]; else process.env[name] = before; });
}

/** In-memory user row whose updateOne honours the filters the service uses. */
function fakeUserRow(t, row) {
  const writes = [];
  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...row, mfaBackupCodes: [...(row.mfaBackupCodes || [])] }) }));
  t.mock.method(User, 'updateOne', async (filter, update) => {
    writes.push([filter, update]);
    if (String(filter._id) !== String(row._id)) return { modifiedCount: 0 };
    if (filter.mfaEnabled === true && !row.mfaEnabled) return { modifiedCount: 0 };
    if (filter.$or) {
      const last = row.mfaLastUsedStep;
      const step = update.$set.mfaLastUsedStep;
      if (!(last === undefined || last === null || last < step)) return { modifiedCount: 0 };
    }
    if (filter.mfaBackupCodes && !row.mfaBackupCodes.includes(filter.mfaBackupCodes)) return { modifiedCount: 0 };
    if (update.$set) Object.assign(row, update.$set);
    if (update.$pull) row.mfaBackupCodes = row.mfaBackupCodes.filter((c) => c !== update.$pull.mfaBackupCodes);
    return { modifiedCount: 1 };
  });
  return writes;
}

// ── Storage ──────────────────────────────────────────────────────────────────

test('TOTP secret is sealed at rest and opens back; legacy plaintext still reads', () => {
  const sealed = secrets.sealSecret(PLAIN_SECRET);
  assert.ok(sealed.startsWith('enc:v1:'));
  assert.ok(!sealed.includes(PLAIN_SECRET));
  assert.notEqual(secrets.sealSecret(PLAIN_SECRET), sealed, 'random IV');
  assert.equal(secrets.openSecret(sealed), PLAIN_SECRET);
  assert.equal(secrets.openSecret(PLAIN_SECRET), PLAIN_SECRET, 'legacy plaintext');
  const parts = sealed.split(':');
  parts[4] = Buffer.from('tampered').toString('base64');
  assert.equal(secrets.openSecret(parts.join(':')), null, 'tampering fails closed');
  assert.equal(secrets.openSecret(undefined), null);
});

test('setting MFA_SECRET_KEY later does not lock out secrets sealed under JWT_SECRET', (t) => {
  withEnv(t, 'MFA_SECRET_KEY', undefined);
  const sealed = secrets.sealSecret(PLAIN_SECRET);
  const code = secrets.hashBackupCode('ABCD1234');
  withEnv(t, 'MFA_SECRET_KEY', 'a-new-dedicated-mfa-key');
  assert.equal(secrets.openSecret(sealed), PLAIN_SECRET);
  assert.equal(secrets.findBackupCode([code], 'abcd1234'), code);
});

test('backup codes: keyed hash, typing-tolerant, legacy plaintext accepted, returns the stored entry', () => {
  const { plain, stored } = secrets.newBackupCodes(8);
  assert.equal(plain.length, 8);
  assert.ok(plain.every((c) => /^[0-9A-F]{8}$/.test(c)));
  assert.ok(stored.every((c) => c.startsWith('h1:') && !plain.some((p) => c.includes(p))));
  assert.equal(secrets.findBackupCode(stored, plain[3]), stored[3]);
  assert.equal(secrets.findBackupCode(stored, ` ${plain[3].slice(0, 4).toLowerCase()}-${plain[3].slice(4)} `), stored[3]);
  assert.equal(secrets.findBackupCode(stored, '00000000'), null);
  assert.equal(secrets.findBackupCode(['ONE-CODE', ...stored], 'onecode'), 'ONE-CODE', 'legacy plaintext');
  assert.equal(secrets.findBackupCode(stored, ''), null);
  assert.equal(secrets.findBackupCode(undefined, plain[0]), null);
});

// ── Replay and double-spend ──────────────────────────────────────────────────

test('a TOTP code signs in once: the same code (or an older one in the window) is refused', async (t) => {
  const row = { _id: oid(), role: 'tenant_owner', mfaEnabled: true, mfaSecret: secrets.sealSecret(PLAIN_SECRET), mfaBackupCodes: [] };
  fakeUserRow(t, row);
  const now = codeAt(PLAIN_SECRET);
  assert.deepEqual(await mfa.verifyLoginMfa(row._id, now), { method: 'totp' });
  await assert.rejects(mfa.verifyLoginMfa(row._id, now), { statusCode: 400 }, 'replay');
  const previous = codeAt(PLAIN_SECRET, Date.now() - 30_000);
  if (previous !== now) await assert.rejects(mfa.verifyLoginMfa(row._id, previous), { statusCode: 400 }, 'older step');
});

test('two concurrent sign-ins with the same TOTP code: only one wins', async (t) => {
  const row = { _id: oid(), role: 'tenant_owner', mfaEnabled: true, mfaSecret: secrets.sealSecret(PLAIN_SECRET), mfaBackupCodes: [] };
  fakeUserRow(t, row);
  const code = codeAt(PLAIN_SECRET);
  const results = await Promise.allSettled([mfa.verifyLoginMfa(row._id, code), mfa.verifyLoginMfa(row._id, code)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
});

test('a backup code is spent once, even under concurrency', async (t) => {
  const { plain, stored } = secrets.newBackupCodes(2);
  const row = { _id: oid(), role: 'tenant_owner', mfaEnabled: true, mfaSecret: secrets.sealSecret(PLAIN_SECRET), mfaBackupCodes: stored };
  fakeUserRow(t, row);
  const results = await Promise.allSettled([mfa.verifyLoginMfa(row._id, plain[0]), mfa.verifyLoginMfa(row._id, plain[0])]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.deepEqual(row.mfaBackupCodes, [stored[1]]);
  await assert.rejects(mfa.verifyLoginMfa(row._id, plain[0]), { statusCode: 400 });
});

test('a legacy plaintext secret still signs in and is re-sealed in the same write', async (t) => {
  const row = { _id: oid(), role: 'tenant_owner', mfaEnabled: true, mfaSecret: PLAIN_SECRET, mfaBackupCodes: ['LEGACY01'] };
  const writes = fakeUserRow(t, row);
  assert.deepEqual(await mfa.verifyLoginMfa(row._id, codeAt(PLAIN_SECRET)), { method: 'totp' });
  assert.ok(row.mfaSecret.startsWith('enc:v1:'));
  assert.equal(secrets.openSecret(row.mfaSecret), PLAIN_SECRET);
  assert.equal(writes.length, 1, 'claim and re-seal are one atomic write');
  // Legacy plaintext backup code still works.
  assert.deepEqual(await mfa.verifyLoginMfa(row._id, 'legacy01'), { method: 'backup' });
});

test('disable refuses a replayed code', async (t) => {
  const row = { _id: oid(), role: 'tenant_owner', mfaEnabled: true, mfaSecret: secrets.sealSecret(PLAIN_SECRET), mfaBackupCodes: [] };
  fakeUserRow(t, row);
  const code = codeAt(PLAIN_SECRET);
  await mfa.verifyLoginMfa(row._id, code);
  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...row, save: async () => {} }) }));
  await assert.rejects(mfa.disableMfa(row._id, code), { statusCode: 400 });
});

// ── Setup ────────────────────────────────────────────────────────────────────

test('enable stores the secret sealed and returns it in plain text once', async (t) => {
  const doc = { _id: oid(), email: 'a@b.co', mfaEnabled: false, save: async () => {} };
  t.mock.method(User, 'findById', async () => doc);
  const out = await mfa.enableMfa(doc._id);
  assert.match(out.secret, /^[A-Z2-7]{32}$/);
  assert.ok(doc.mfaSecret.startsWith('enc:v1:'));
  assert.equal(secrets.openSecret(doc.mfaSecret), out.secret);
  assert.ok(out.otpauthUrl.includes(out.secret));
});

test('setup verification stores hashed backup codes and spends the setup code', async (t) => {
  const doc = { _id: oid(), mfaEnabled: false, mfaSecret: secrets.sealSecret(PLAIN_SECRET), save: async () => {} };
  t.mock.method(User, 'findById', () => ({ select: async () => doc }));
  const out = await mfa.verifyMfaSetup(doc._id, codeAt(PLAIN_SECRET));
  assert.equal(doc.mfaEnabled, true);
  assert.equal(out.backupCodes.length, 8);
  assert.ok(doc.mfaBackupCodes.every((c) => c.startsWith('h1:')));
  assert.equal(secrets.findBackupCode(doc.mfaBackupCodes, out.backupCodes[0]), doc.mfaBackupCodes[0]);
  assert.equal(doc.mfaLastUsedStep, Math.floor(Date.now() / 30000));
});

test('non-string or oversized codes are a 400, never a 500', async () => {
  for (const code of [123456, ['123456'], { $gt: '' }, '', 'x'.repeat(17)])
    await assert.rejects(mfa.verifyLoginMfa(oid(), code), { statusCode: 400 });
});
