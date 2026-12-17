'use strict';
// Reservation codes (05 §2). Only HMAC hashes are stored; the raw token and
// backup code are returned to the customer once and regenerated on request.
//  QR payload : 'dhr1.' + 32 random bytes base64url (opaque, 256-bit)
//  Backup code: 8 Crockford base32 chars without I L O U, shown 'XXXX-XXXX',
//               hashed with the branch id so it only means something there.
const crypto = require('node:crypto');
const { PickupError } = require('./errors');

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford, no I L O U

function pepper() {
  const value = process.env.PICKUP_CODE_PEPPER;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === 'test') return 'pickup-test-pepper-not-secret';
  throw new PickupError(503, 'PICKUP_CODES_NOT_CONFIGURED', 'Pickup codes are not configured on the server.');
}

const hmac = (value) => crypto.createHmac('sha256', pepper()).update(value).digest('hex');

function newToken() { return crypto.randomBytes(32).toString('base64url'); }

function newBackupCode() {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % 32]; // 256 % 32 === 0 → unbiased
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

const codeHashOf = (token) => hmac(`qr:${token}`);
const backupHashOf = (shopId, code) => hmac(`backup:${String(shopId).toLowerCase()}:${code}`);

/** Normalise a typed backup code to 'XXXX-XXXX' (Crockford aliases folded), else null. */
function normaliseBackup(input) {
  const raw = String(input || '').toUpperCase().replace(/[\s-]/g, '')
    .replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!/^[0-9A-HJKMNP-TV-Z]{8}$/.test(raw)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/**
 * Classify a scanned/typed value.
 * → { kind:'qr', codeHash } | { kind:'backup', code } | { kind:'payment' } | { kind:'invalid' }
 */
function parseLookup(input) {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value || value.length > 300) return { kind: 'invalid' };
  if (/^dhp-/i.test(value) || /^https?:\/\//i.test(value) || /paystack|checkout/i.test(value)) return { kind: 'payment' };
  if (value.startsWith('dhr1.')) {
    const token = value.slice(5);
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? { kind: 'qr', codeHash: codeHashOf(token) } : { kind: 'invalid' };
  }
  const code = normaliseBackup(value);
  return code ? { kind: 'backup', code } : { kind: 'invalid' };
}

module.exports = { newToken, newBackupCode, codeHashOf, backupHashOf, normaliseBackup, parseLookup, pepper };
