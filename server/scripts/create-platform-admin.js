#!/usr/bin/env node
// scripts/create-platform-admin.js
//
// Create (or reset) a tenant-less platform super_admin on the CURRENT database.
// Real-environment sibling of createSeedAdmin.js: that script is deliberately
// guarded to *_seed databases with a known default password; this one is
// designed for real databases and therefore has NO default password, validates
// strength like services/user.service.js, refuses to repurpose customer/tenant
// accounts without --promote, and writes one auditlogs entry per write.
//
// Usage:
//   node -r dotenv/config scripts/create-platform-admin.js \
//     --email superadmin@drinksharbour.com --password 'Str0ng!Pass1'
//   ADMIN_PASSWORD='...' node -r dotenv/config scripts/create-platform-admin.js \
//     --email superadmin@drinksharbour.com
// (Prefer the env form: --password on argv is visible in `ps` and shell history.)
//
// The plaintext password is never echoed, logged, or audited.

'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { parseArgv, get, bool } = require('./lib/flags');
const { platformIdentity } = require('../utils/customerIdentity');

// Same policy as services/user.service.js (register + reset). Duplicated inline
// on purpose: extracting a shared util is a service refactor out of scope here.
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;

function assertPasswordStrength(password) {
  if (!password || String(password).length < 8) {
    throw new Error('Password must be at least 8 characters long');
  }
  if (!PASSWORD_REGEX.test(String(password))) {
    throw new Error(
      'Password must include upper case, lower case, a digit and a special character (@$!%*?&)'
    );
  }
}

/**
 * Decide what to do given DB lookups.
 * @returns {{ mode: 'create'|'update'|'refuse', reason: string }}
 */
function planAction({ platformUser, anyUser, promote, softDeleted }) {
  if (platformUser) {
    if (softDeleted && !promote) {
      return { mode: 'refuse', reason: 'Account exists but was soft-deleted. Re-run with --promote to restore it as a platform admin explicitly.' };
    }
    return { mode: 'update', reason: `Existing platform account (${platformUser.role || 'unknown role'}) will be updated idempotently` };
  }
  if (anyUser) {
    if (softDeleted && !promote) {
      return { mode: 'refuse', reason: 'Email belongs to a soft-deleted account. Re-run with --promote to restore it as a platform admin explicitly.' };
    }
    if (!promote) {
      return {
        mode: 'refuse',
        reason: `Email already belongs to a ${anyUser.role} account${anyUser.tenant ? ' attached to a tenant' : ''}. Re-run with --promote to repurpose it explicitly.`,
      };
    }
    return { mode: 'update', reason: `--promote given: existing ${anyUser.role} account will be repurposed` };
  }
  return { mode: 'create', reason: 'No existing account with this email' };
}

const BCRYPT_COST = 12; // services/user.service.js:75

async function main() {
  const args = parseArgv(process.argv.slice(2));
  const email = String(get(args, 'email') || '').toLowerCase().trim();
  const password = String(get(args, 'password', 'ADMIN_PASSWORD') || '');
  const promote = bool(get(args, 'promote'));
  const firstName = String(get(args, 'first-name') || 'Platform').trim();
  const lastName = String(get(args, 'last-name') || 'Admin').trim();

  if (!email) throw new Error('--email is required');
  if (!email.includes('@')) throw new Error(`--email must be a valid email address, got "${email}"`);
  assertPasswordStrength(password); // throws with the policy message

  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');

  await mongoose.connect(uri);
  const dbName = mongoose.connection.db.databaseName;
  console.log(`→ database: ${dbName}`);

  const User = require('../models/User');
  const platformUser = await User.findOne({ email, ...platformIdentity() });
  const anyUser = platformUser || (await User.findOne({ email }));
  const plan = planAction({
    platformUser,
    anyUser,
    promote,
    softDeleted: Boolean((platformUser || anyUser) && (platformUser || anyUser).deletedAt),
  });
  if (plan.mode === 'refuse') {
    await mongoose.disconnect();
    throw new Error(plan.reason);
  }
  console.log(`→ ${plan.reason}`);

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  // MFA is only (re)disabled for fresh accounts and explicit promotions. A
  // routine idempotent password-reset re-run must never silently downgrade an
  // account that later had TOTP enabled.
  const promoted = Boolean(plan.mode === 'update' && promote && anyUser && !platformUser);
  const accountFields = {
    role: 'super_admin',
    isEmailVerified: true,
    emailVerifiedAt: new Date(),
    status: 'active',
    failedLoginAttempts: 0,
    accountLockedUntil: null,
    passwordChangedAt: new Date(),
    ...(plan.mode === 'create' || promoted ? { mfaEnabled: false } : {}),
    ...(promoted ? { deletedAt: undefined } : {}),
  };
  // loginScope is derived by the model's own hooks — never set it here.
  // isActive is not a schema field (derived from status in the service).

  let user;
  if (plan.mode === 'update') {
    user = (platformUser || anyUser);
    Object.assign(user, { passwordHash, firstName, lastName, displayName: `${firstName} ${lastName}`.trim(), ...accountFields });
    user.set('tenant', undefined); // platform admins are never attached to a tenant
    await user.save();
  } else {
    user = await User.create({
      email,
      passwordHash,
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`.trim(),
      ...accountFields,
    });
  }

  // A failed audit insert must never fail silently: the account write already
  // happened, so the operator needs to know this write is unlogged (a retry
  // heals it — the update path is idempotent and each write inserts one entry).
  try {
    await mongoose.connection.db.collection('auditlogs').insertOne({
      actorUserId: user._id,
      actorRole: 'system',
      actorEmail: email,
      action: 'SUPER_ADMIN_ACCOUNT_CREATE',
      actionCategory: 'create',
      targetType: 'User',
      targetId: user._id,
      targetTenantId: null,
      justification: 'Explicit user request: create platform super-admin login not attached to any tenant',
      changes: { before: null, after: { role: user.role, tenant: null, status: 'active', isEmailVerified: true } },
      result: 'success',
      timestamp: new Date(),
    });
  } catch (auditErr) {
    console.error(`⚠️  Account written but the audit entry failed: ${auditErr.message}. Re-run the script to retry.`);
    throw auditErr;
  }

  console.log(`✓ ${plan.mode === 'create' ? 'Created' : 'Updated'} super_admin "${email}" in "${dbName}"`);
  console.log(`  role     : ${user.role}`);
  console.log(`  tenant   : none (platform)`);
  console.log(`  password : (not echoed)`);
  await mongoose.disconnect();
}

module.exports = { assertPasswordStrength, planAction };

// main() is wired in the second half of this file (only runs when invoked
// directly — requiring this module from tests must have no side effects).
if (require.main === module) {
  main().catch(async (err) => {
    console.error('💥', err.message);
    if (process.env.DEBUG) console.error(err.stack); // full Mongo/Mongoose diagnostics on demand
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    process.exit(1);
  });
}
