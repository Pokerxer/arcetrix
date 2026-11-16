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
//
// The plaintext password is never echoed, logged, or audited.

'use strict';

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
function planAction({ platformUser, anyUser, promote }) {
  if (platformUser) {
    return { mode: 'update', reason: `Existing platform account (${platformUser.role || 'unknown role'}) will be updated idempotently` };
  }
  if (anyUser) {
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

async function main() {
  throw new Error('main() not implemented yet');
}

module.exports = { assertPasswordStrength, planAction };

// main() is wired in the second half of this file (only runs when invoked
// directly — requiring this module from tests must have no side effects).
if (require.main === module) {
  main().catch((err) => {
    console.error('💥', err.message);
    process.exit(1);
  });
}
