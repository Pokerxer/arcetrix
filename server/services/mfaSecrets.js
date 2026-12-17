'use strict';

/**
 * At-rest protection for two-factor data on User.
 *
 * - TOTP secret: AES-256-GCM, stored as `enc:v1:<iv>:<tag>:<ciphertext>`. The
 *   server needs the plaintext back to compute codes, so it is encrypted, not
 *   hashed.
 * - Backup codes: HMAC-SHA256 with a server key, stored as `h1:<hex>`. They
 *   are only ever compared, so they are never stored readable. Without the key
 *   a database leak cannot brute-force the 8-character codes offline.
 *
 * Key: MFA_SECRET_KEY, falling back to JWT_SECRET (the mailCrypto pattern).
 * Reads try BOTH keys, so setting MFA_SECRET_KEY later does not lock anyone
 * out of values written under JWT_SECRET. Rotating away from a key that wrote
 * stored values DOES lock those users out: keep the old one set.
 *
 * Legacy plaintext values (written before 2026-12-15) are still accepted: a
 * secret without the prefix is used as-is, and a backup code without `h1:` is
 * compared as plain text. No migration is needed; secrets are re-sealed on the
 * next successful sign-in, codes on the next regeneration.
 */

const crypto = require('crypto');

const SECRET_PREFIX = 'enc:v1:';
const CODE_PREFIX = 'h1:';

function keys() {
  const raw = [process.env.MFA_SECRET_KEY, process.env.JWT_SECRET]
    .filter((v) => typeof v === 'string' && v.length > 0);
  if (!raw.length) throw new Error('Set MFA_SECRET_KEY (or JWT_SECRET) before using two-factor sign-in');
  return [...new Set(raw)].map((secret) => crypto.createHash('sha256').update(`mfa:${secret}`).digest());
}

const isSealed = (stored) => typeof stored === 'string' && stored.startsWith(SECRET_PREFIX);

function sealSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keys()[0], iv);
  const ciphertext = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `${SECRET_PREFIX}${[iv, cipher.getAuthTag(), ciphertext].map((b) => b.toString('base64')).join(':')}`;
}

/** Plain TOTP secret, or null when it cannot be read (never throws). */
function openSecret(stored) {
  if (typeof stored !== 'string' || !stored) return null;
  if (!isSealed(stored)) return stored; // legacy plaintext
  const [iv, tag, ciphertext] = stored.slice(SECRET_PREFIX.length).split(':');
  if (!iv || !tag || !ciphertext) return null;
  for (const key of keys()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
    } catch {
      // wrong key or tampered: try the next key
    }
  }
  return null;
}

/** Case, spaces and dashes never matter when typing a backup code. */
const normalizeBackupCode = (code) => String(code || '').toUpperCase().replace(/[\s-]/g, '');

const hmac = (key, code) => crypto.createHmac('sha256', key).update(normalizeBackupCode(code)).digest('hex');
const hashBackupCode = (code) => `${CODE_PREFIX}${hmac(keys()[0], code)}`;

function safeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/**
 * @returns the STORED entry that matches `code` (pass it to $pull), or null.
 */
function findBackupCode(stored, code) {
  const typed = normalizeBackupCode(code);
  if (!typed || !Array.isArray(stored)) return null;
  const candidates = keys().map((key) => `${CODE_PREFIX}${hmac(key, typed)}`);
  for (const entry of stored) {
    if (typeof entry !== 'string') continue;
    const match = entry.startsWith(CODE_PREFIX)
      ? candidates.some((c) => safeEqual(entry, c))
      : safeEqual(normalizeBackupCode(entry), typed);
    if (match) return entry;
  }
  return null;
}

/** 8 fresh codes: `plain` is shown once, `stored` is what goes on the user. */
function newBackupCodes(count = 8) {
  const plain = Array.from({ length: count }, () => crypto.randomBytes(4).toString('hex').toUpperCase());
  return { plain, stored: plain.map(hashBackupCode) };
}

module.exports = {
  sealSecret,
  openSecret,
  isSealed,
  hashBackupCode,
  findBackupCode,
  newBackupCodes,
  normalizeBackupCode,
  SECRET_PREFIX,
  CODE_PREFIX,
};
