// services/mfa.service.js
//
// TOTP MFA implementation (RFC 6238) using only Node.js built-in crypto.
// Replaces the @otplib dependency which pulled in @scure/base v2 (ESM-only)
// and crashed every serverless cold-start with ERR_REQUIRE_ESM.

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { sealSecret, openSecret, isSealed, findBackupCode, newBackupCodes } = require('./mfaSecrets');

const ISSUER = 'DrinksHarbour';

// ── Inline TOTP (RFC 6238) ────────────────────────────────────────────────────

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let out = '', buffer = 0, bitsLeft = 0;
  for (const byte of buf) {
    buffer = (buffer << 8) | byte;
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      bitsLeft -= 5;
      out += BASE32_ALPHABET[(buffer >> bitsLeft) & 31];
    }
  }
  if (bitsLeft > 0) out += BASE32_ALPHABET[(buffer << (5 - bitsLeft)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = str.toUpperCase().replace(/=+$/, '');
  const bytes = [];
  let buffer = 0, bitsLeft = 0;
  for (const ch of clean) {
    const val = BASE32_ALPHABET.indexOf(ch);
    if (val === -1) continue;
    buffer = (buffer << 5) | val;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bitsLeft -= 8;
      bytes.push((buffer >> bitsLeft) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

function hotpCode(keyBuf, counter) {
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(0, 0);
  msg.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', keyBuf).update(msg).digest();
  const offset = hmac[19] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) |
               ((hmac[offset + 1] & 0xff) << 16) |
               ((hmac[offset + 2] & 0xff) << 8) |
               (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

// ── Drop-in replacements for the three otplib calls used below ────────────────

const generateTotpSecret = () => base32Encode(crypto.randomBytes(20));

const buildOtpauthUrl = (secret, userEmail, issuer = ISSUER) => {
  const label = encodeURIComponent(`${issuer}:${userEmail}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${label}?${params}`;
};

/**
 * The 30-second time step `code` matches (window ±1), or null.
 * `secret` may be sealed (enc:v1:) or legacy plaintext.
 */
const totpStep = (secret, code, now = Date.now()) => {
  const plain = openSecret(secret);
  if (!plain || typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const keyBuf = base32Decode(plain);
  const T = Math.floor(now / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    if (hotpCode(keyBuf, T + delta) === code) return T + delta;
  }
  return null;
};

/** Boolean check only. Does NOT stop a replay: sign-in paths use claimTotpStep. */
const verifyTotp = (secret, code) => totpStep(secret, code) !== null;

/**
 * Spend a TOTP time step: succeeds only if no code from this step or a later
 * one was accepted before, so a code (or an older one still in the window)
 * cannot be replayed. Atomic, so two concurrent uses cannot both win.
 * `extra` adds identity conditions; `set` rides along (e.g. a re-sealed secret).
 */
const claimTotpStep = async (userId, step, extra = {}, set = {}) => {
  const result = await User.updateOne(
    {
      _id: userId,
      ...extra,
      $or: [{ mfaLastUsedStep: { $exists: false } }, { mfaLastUsedStep: null }, { mfaLastUsedStep: { $lt: step } }],
    },
    { $set: { mfaLastUsedStep: step, ...set } },
  );
  return result.modifiedCount === 1;
};

/** Remove one stored backup code atomically; false if it was already used. */
const consumeBackupCode = async (userId, stored, extra = {}) => {
  const result = await User.updateOne(
    { _id: userId, ...extra, mfaBackupCodes: stored },
    { $pull: { mfaBackupCodes: stored } },
  );
  return result.modifiedCount === 1;
};

/**
 * Check a sign-in code: TOTP (replay-safe) or a backup code (spent once).
 * A legacy plaintext secret is re-sealed in the same write.
 * @returns {Promise<'totp'|'backup'|null>}
 */
const spendCode = async (user, code, extra = {}) => {
  const step = totpStep(user.mfaSecret, code);
  if (step !== null) {
    const reseal = user.mfaSecret && !isSealed(user.mfaSecret)
      ? { mfaSecret: sealSecret(user.mfaSecret) }
      : {};
    return (await claimTotpStep(user._id, step, extra, reseal)) ? 'totp' : null;
  }
  const stored = findBackupCode(user.mfaBackupCodes, code);
  if (stored && (await consumeBackupCode(user._id, stored, extra))) return 'backup';
  return null;
};

/**
 * Enable MFA for a user.
 * 1. Generate a new TOTP secret
 * 2. Store it on the user (mfaEnabled stays false until verified)
 * 3. Return the secret + otpauth URL for the client to display as a QR code
 * 4. Client scans QR, enters a verification code → calls verifyMfaSetup()
 */
// Codes come straight from JSON bodies (the route validators are inert): a
// number/array/object would reach .toUpperCase() and 500.
function assertCode(code) {
  if (typeof code !== 'string' || !code.trim() || code.length > 16) {
    throw new ValidationError('Verification code must be text');
  }
}

const enableMfa = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('User not found');

  if (user.mfaEnabled) {
    throw new ValidationError('MFA is already enabled for this account');
  }

  const secret = generateTotpSecret();
  // Stored sealed; the plaintext leaves the server once, for the QR code.
  user.mfaSecret = sealSecret(secret);
  user.mfaMethod = 'totp';
  user.mfaLastUsedStep = undefined;
  // mfaEnabled stays false until the user verifies they can generate codes
  await user.save();

  const otpauthUrl = buildOtpauthUrl(secret, user.email);

  return {
    secret,
    otpauthUrl,
    message: 'Scan the QR code with your authenticator app, then verify with a code.',
  };
};

/**
 * Verify MFA setup — called after the user scans the QR code and enters a TOTP code.
 * If the code matches, set mfaEnabled = true and generate 8 one-time backup
 * codes (stored hashed, returned in plain text this once).
 */
const verifyMfaSetup = async (userId, code) => {
  assertCode(code);
  const user = await User.findById(userId).select('+mfaSecret');
  if (!user) throw new NotFoundError('User not found');

  if (!user.mfaSecret) {
    throw new ValidationError('MFA setup not initiated. Call enableMfa first.');
  }

  if (user.mfaEnabled) {
    throw new ValidationError('MFA is already enabled');
  }

  const step = totpStep(user.mfaSecret, code);
  if (step === null) {
    throw new ValidationError('Invalid verification code. Please try again.');
  }

  const codes = newBackupCodes(8);
  user.mfaEnabled = true;
  user.mfaEnabledAt = new Date();
  if (!isSealed(user.mfaSecret)) user.mfaSecret = sealSecret(user.mfaSecret);
  // The setup code is spent: it cannot be replayed to sign in.
  user.mfaLastUsedStep = step;
  user.mfaBackupCodes = codes.stored;

  await user.save();

  return {
    message: 'MFA enabled successfully. Save your backup codes — you will need them if you lose access to your authenticator app.',
    backupCodes: codes.plain,
  };
};

/**
 * Disable MFA for a user.
 * Requires the current TOTP code or a backup code to prevent accidental lockout.
 */
const disableMfa = async (userId, code) => {
  assertCode(code);
  const user = await User.findById(userId).select('+mfaSecret +mfaBackupCodes');
  if (!user) throw new NotFoundError('User not found');

  if (!user.mfaEnabled) {
    throw new ValidationError('MFA is not enabled for this account');
  }

  // Accept either a TOTP code (not a replayed one) or an unused backup code
  if (!(await spendCode(user, code))) {
    throw new ValidationError('Invalid verification code. Please try again.');
  }

  user.mfaEnabled = false;
  user.mfaMethod = 'none';
  user.mfaSecret = undefined;
  user.mfaBackupCodes = [];
  user.mfaEnabledAt = undefined;
  user.mfaLastUsedStep = undefined;
  await user.save();

  return { message: 'MFA disabled successfully' };
};

/**
 * Verify a TOTP/backup code for a login MFA challenge.
 * A TOTP code is accepted once per time step; a backup code is spent once.
 * Both writes are atomic, so a code cannot win twice under concurrency.
 */
const verifyLoginMfa = async (userId, code) => {
  assertCode(code);
  const user = await User.findById(userId).select('+mfaSecret +mfaBackupCodes');
  if (!user) throw new NotFoundError('User not found');
  if (user.role === 'customer' && user.tenant) throw new ValidationError('Sign in through your store');

  if (!user.mfaEnabled) {
    throw new ValidationError('MFA is not enabled for this account');
  }

  const method = await spendCode(user, code, { mfaEnabled: true });
  if (method) return { method };

  throw new ValidationError('Invalid MFA code. Please try again.');
};

/**
 * Issue a short-lived MFA-verified JWT.
 * The client sends this as the Bearer token to MFA-protected routes.
 * Expires in 10 minutes. Payload: { userId, type: 'mfa', jti }.
 */
const generateMfaVerifiedToken = (userId) => {
  const payload = {
    userId,
    type: 'mfa',
    jti: crypto.randomUUID(),
  };
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: '10m',
  });
};

/**
 * Verify an MFA-verified JWT.
 * Returns the decoded payload if valid and of type 'mfa', else null.
 */
const verifyMfaVerifiedToken = (token) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded && decoded.type === 'mfa' && decoded.userId) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
};

module.exports = {
  assertCode,
  generateTotpSecret,
  buildOtpauthUrl,
  verifyTotp,
  totpStep,
  claimTotpStep,
  consumeBackupCode,
  spendCode,
  enableMfa,
  verifyMfaSetup,
  disableMfa,
  verifyLoginMfa,
  generateMfaVerifiedToken,
  verifyMfaVerifiedToken,
};