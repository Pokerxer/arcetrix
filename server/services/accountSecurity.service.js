// services/accountSecurity.service.js
//
// The signed-in user's own security surface (Arcetrix Core /profile/security,
// storefront later): active sessions, instant access-token revocation
// (User.tokenVersion), MFA backup-code regeneration and a recent security
// activity list. Everything acts on req.user._id only; ids from the client
// are matched together WITH the user id, so another user's session is a 404.
//
// Contract: docs/superpowers/specs/RESUME-core-user-account.md.

const crypto = require('crypto');
const { newBackupCodes } = require('./mfaSecrets');
const mongoose = require('mongoose');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AuditLog = require('../models/AuditLog');
const { NotFoundError, ValidationError } = require('../utils/errors');

const SESSION_LIMIT = 50;
const ACTIVITY_LIMIT = 50;
const BACKUP_CODE_COUNT = 8;

// Every action this service records or shows. The activity list reads only these.
const SECURITY_ACTIONS = {
  SIGN_IN: 'ACCOUNT_SIGN_IN',
  SIGN_IN_FAILED: 'ACCOUNT_SIGN_IN_FAILED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  MFA_CHALLENGE_FAILED: 'ACCOUNT_MFA_CHALLENGE_FAILED',
  SIGN_OUT: 'ACCOUNT_SIGN_OUT',
  PASSWORD_CHANGED: 'ACCOUNT_PASSWORD_CHANGED',
  MFA_ENABLED: 'ACCOUNT_MFA_ENABLED',
  MFA_DISABLED: 'ACCOUNT_MFA_DISABLED',
  BACKUP_CODES_REGENERATED: 'ACCOUNT_MFA_BACKUP_CODES_REGENERATED',
  SESSION_REVOKED: 'ACCOUNT_SESSION_REVOKED',
  OTHER_SESSIONS_REVOKED: 'ACCOUNT_OTHER_SESSIONS_REVOKED',
};
const ACTION_LABELS = {
  [SECURITY_ACTIONS.SIGN_IN]: 'Signed in',
  [SECURITY_ACTIONS.SIGN_IN_FAILED]: 'Failed sign-in (wrong password)',
  [SECURITY_ACTIONS.ACCOUNT_LOCKED]: 'Account locked after failed sign-ins',
  [SECURITY_ACTIONS.MFA_CHALLENGE_FAILED]: 'Failed two-factor code at sign-in',
  [SECURITY_ACTIONS.SIGN_OUT]: 'Signed out',
  [SECURITY_ACTIONS.PASSWORD_CHANGED]: 'Password changed',
  [SECURITY_ACTIONS.MFA_ENABLED]: 'Two-factor sign-in turned on',
  [SECURITY_ACTIONS.MFA_DISABLED]: 'Two-factor sign-in turned off',
  [SECURITY_ACTIONS.BACKUP_CODES_REGENERATED]: 'Backup codes regenerated',
  [SECURITY_ACTIONS.SESSION_REVOKED]: 'Signed out a session',
  [SECURITY_ACTIONS.OTHER_SESSIONS_REVOKED]: 'Signed out all other sessions',
};
const AUDIT_ROLES = ['super_admin', 'admin', 'tenant_admin', 'tenant_owner', 'tenant_staff', 'customer'];

const isObjectId = (v) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);

/** "1.2.3.4" → "1.2.3.x"; IPv6 keeps the first 3 groups. Never the full address. */
function maskIp(ip) {
  if (typeof ip !== 'string' || !ip) return null;
  const v4 = ip.replace(/^::ffff:/, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) {
    if (v4.startsWith('127.')) return 'this server (local)';
    return `${v4.split('.').slice(0, 3).join('.')}.x`;
  }
  // Loopback: the admin app signs in from its own server, so say so rather
  // than masking "::1" into something that looks like a real address.
  if (ip === '::1') return 'this server (local)';
  if (ip.includes(':')) {
    const groups = ip.split('::')[0].split(':').filter(Boolean).slice(0, 3);
    return groups.length ? `${groups.join(':')}:…` : null;
  }
  return null;
}

/** Short device label from a User-Agent ("Chrome on macOS"). No library: a best guess is enough. */
function deviceLabel(ua) {
  if (typeof ua !== 'string' || !ua.trim()) return 'Unknown device';
  const browser =
    /Edg\//.test(ua) ? 'Edge'
      : /OPR\/|Opera/.test(ua) ? 'Opera'
        : /Firefox\//.test(ua) ? 'Firefox'
          : /Chrome\//.test(ua) ? 'Chrome'
            : /Safari\//.test(ua) ? 'Safari'
              : /okhttp|Expo|ReactNative|Dalvik|CFNetwork/i.test(ua) ? 'Mobile app'
                : /node|undici|axios|curl|Postman/i.test(ua) ? 'API client'
                  : 'Browser';
  const os =
    /iPhone|iPad|iPod/.test(ua) ? 'iOS'
      : /Android/.test(ua) ? 'Android'
        : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
          : /Windows/.test(ua) ? 'Windows'
            : /Linux/.test(ua) ? 'Linux'
              : null;
  return os ? `${browser} on ${os}` : browser;
}

/**
 * Append one security event for a user. Never throws: a failed audit write
 * must not fail a sign-in or a password change.
 */
async function recordSecurityEvent(user, action, { req, ipAddress, userAgent, result = 'success', detail } = {}) {
  try {
    if (!user?._id) return;
    await AuditLog.create({
      actorUserId: user._id,
      actorRole: AUDIT_ROLES.includes(user.role) ? user.role : 'system',
      actorEmail: user.email,
      action,
      actionCategory: 'auth',
      targetType: 'User',
      targetId: user._id,
      ipAddress: ipAddress || req?.ip || undefined,
      userAgent: (userAgent || req?.get?.('User-Agent') || '').slice(0, 512) || undefined,
      result,
      ...(detail ? { justification: String(detail).slice(0, 200) } : {}),
      timestamp: new Date(),
    });
  } catch (error) {
    console.error('security event not recorded', action, error.message);
  }
}

/**
 * Kill every access token issued so far for this user (protect compares the
 * token's `tv` with User.tokenVersion). Refresh tokens are untouched here:
 * a device whose refresh token is still valid gets a new access token on its
 * next refresh; callers revoke refresh tokens separately when that device
 * must be signed out too.
 */
async function bumpTokenVersion(userId, { session } = {}) {
  const updated = await User.findOneAndUpdate(
    { _id: userId },
    { $inc: { tokenVersion: 1 } },
    { new: true, projection: { tokenVersion: 1 }, ...(session ? { session } : {}) },
  ).lean();
  return updated?.tokenVersion ?? null;
}

function activeSessionFilter(userId) {
  return { user: userId, revokedAt: null, expiresAt: { $gt: new Date() } };
}

/** GET /api/users/me/sessions */
async function listSessions(user, tokenPayload) {
  const rows = await RefreshToken.find(activeSessionFilter(user._id))
    .select('_id jti sessionId issuedAt lastUsedAt userAgent ipAddress expiresAt')
    .sort({ lastUsedAt: -1, issuedAt: -1 })
    .limit(SESSION_LIMIT)
    .lean();
  // Only a token minted with `sid` can name its own session. Legacy tokens
  // (no sid) get no "current" badge rather than a guess.
  const currentSid = typeof tokenPayload?.sid === 'string' ? tokenPayload.sid : null;
  const sessions = rows.map((row) => {
    const sessionId = row.sessionId || row.jti;
    return {
      id: String(row._id),
      device: deviceLabel(row.userAgent),
      ipAddress: maskIp(row.ipAddress),
      signedInAt: row.issuedAt || null,
      lastUsedAt: row.lastUsedAt || row.issuedAt || null,
      expiresAt: row.expiresAt,
      current: !!currentSid && sessionId === currentSid,
    };
  });
  return { sessions, currentIdentified: sessions.some((s) => s.current) };
}

/** DELETE /api/users/me/sessions/:id — own session only, otherwise 404. */
async function revokeSession(user, id, req) {
  if (!isObjectId(id)) throw new NotFoundError('Session not found');
  const row = await RefreshToken.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(id), ...activeSessionFilter(user._id) },
    { $set: { revokedAt: new Date(), revokedBy: user._id, revokeReason: 'user_revoke' } },
    { new: true, projection: { sessionId: 1, jti: 1, userAgent: 1 } },
  ).lean();
  if (!row) throw new NotFoundError('Session not found');
  const current = typeof req?.tokenPayload?.sid === 'string' && (row.sessionId || row.jti) === req.tokenPayload.sid;
  await recordSecurityEvent(user, SECURITY_ACTIONS.SESSION_REVOKED, { req, detail: deviceLabel(row.userAgent) });
  // The revoked device cannot refresh any more. Its current access token is
  // only stopped when the token version moves, which would also cut every
  // other session's access token, so revoke-one does not bump it.
  return { revoked: true, current };
}

/**
 * POST /api/users/me/sessions/revoke-others — revoke every refresh token
 * except the caller's own sign-in, then bump tokenVersion so the other
 * devices' access tokens die now. The caller's own access token dies too;
 * its refresh token survives, so the client refreshes once and carries on.
 */
async function revokeOtherSessions(user, req) {
  const currentSid = typeof req?.tokenPayload?.sid === 'string' ? req.tokenPayload.sid : null;
  const filter = activeSessionFilter(user._id);
  if (currentSid) filter.$nor = [{ sessionId: currentSid }, { jti: currentSid }];
  const result = await RefreshToken.updateMany(filter, {
    $set: { revokedAt: new Date(), revokedBy: user._id, revokeReason: 'revoke_others' },
  });
  await bumpTokenVersion(user._id);
  await recordSecurityEvent(user, SECURITY_ACTIONS.OTHER_SESSIONS_REVOKED, {
    req, detail: `${result.modifiedCount || 0} session(s)`,
  });
  return {
    revokedCount: result.modifiedCount || 0,
    // Without a sid we could not tell which session is the caller's, so
    // every session (theirs included) was revoked.
    keptCurrent: !!currentSid,
  };
}

/**
 * POST /api/users/mfa/backup-codes — replace every backup code. The caller
 * has already re-proved the password (same lockout as mfa/enable).
 */
async function regenerateBackupCodes(user, req) {
  // Stored as keyed hashes (services/mfaSecrets.js); plain text is shown once.
  const { plain: backupCodes, stored } = newBackupCodes(BACKUP_CODE_COUNT);
  const updated = await User.findOneAndUpdate(
    { _id: user._id, status: 'active', mfaEnabled: true },
    { $set: { mfaBackupCodes: stored } },
    { new: true, projection: { _id: 1 } },
  ).lean();
  if (!updated) throw new ValidationError('Turn on two-factor sign-in before generating backup codes');
  await recordSecurityEvent(user, SECURITY_ACTIONS.BACKUP_CODES_REGENERATED, { req });
  return { backupCodes, remaining: backupCodes.length };
}

/** Count only — the codes themselves are never returned after they are shown once. */
async function backupCodesRemaining(userId) {
  const user = await User.findById(userId).select('+mfaBackupCodes mfaEnabled').lean();
  if (!user?.mfaEnabled) return 0;
  return Array.isArray(user.mfaBackupCodes) ? user.mfaBackupCodes.length : 0;
}

/** GET /api/users/me/security-activity — the caller's own recent security events. */
async function securityActivity(user, { limit } = {}) {
  let max = ACTIVITY_LIMIT;
  if (limit !== undefined) {
    if (typeof limit !== 'string' || !/^[1-9]\d{0,2}$/.test(limit) || Number(limit) > ACTIVITY_LIMIT) {
      throw new ValidationError(`limit must be 1-${ACTIVITY_LIMIT}`);
    }
    max = Number(limit);
  }
  const rows = await AuditLog.find({
    actorUserId: user._id,
    action: { $in: Object.values(SECURITY_ACTIONS) },
  })
    .select('action result ipAddress userAgent timestamp')
    .sort({ timestamp: -1 })
    .limit(max)
    .lean();
  return {
    events: rows.map((row) => ({
      id: String(row._id),
      action: row.action,
      label: ACTION_LABELS[row.action] || row.action,
      result: row.result || 'success',
      at: row.timestamp,
      device: row.userAgent ? deviceLabel(row.userAgent) : null,
      ipAddress: maskIp(row.ipAddress),
    })),
  };
}

module.exports = {
  SECURITY_ACTIONS,
  ACTION_LABELS,
  maskIp,
  deviceLabel,
  recordSecurityEvent,
  bumpTokenVersion,
  listSessions,
  revokeSession,
  revokeOtherSessions,
  regenerateBackupCodes,
  backupCodesRemaining,
  securityActivity,
};
