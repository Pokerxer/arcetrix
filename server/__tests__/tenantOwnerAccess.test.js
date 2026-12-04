// Approving a self-applied tenant used to send nothing: the owner's account had
// a random password and the "application received" email promised login
// instructions that never came. These tests pin the access email.

const test = require('node:test');
const assert = require('node:assert');

const {
  sendTenantOwnerAccess,
  adminBaseUrl,
  INVITE_TTL_MS,
} = require('../services/tenantOwnerAccess.service');

const TENANT_ID = 't1';
const OWNER_ID = 'u1';

function makeOwner(extra = {}) {
  const owner = {
    _id: OWNER_ID,
    email: 'owner@acme.ng',
    firstName: 'Ada',
    tenant: TENANT_ID,
    saved: 0,
    ttlUsed: null,
    generatePasswordResetToken(ttlMs) {
      this.ttlUsed = ttlMs;
      return 'plain-token';
    },
    async save() { this.saved += 1; },
    ...extra,
  };
  return owner;
}

function makeDeps({ owner = makeOwner(), emailFails = false } = {}) {
  const queries = [];
  const sent = [];
  return {
    queries,
    sent,
    owner,
    deps: {
      User: { findOne: async (q) => { queries.push(q); return owner; } },
      emailService: {
        sendTenantOwnerAccessEmail: async (args) => {
          if (emailFails) throw new Error('SMTP 535');
          sent.push(args);
        },
      },
      env: { ADMIN_URL: 'https://admin.drinksharbour.com/' },
    },
  };
}

const approvedTenant = { _id: TENANT_ID, admin: OWNER_ID, name: 'Acme Drinks', slug: 'acme', status: 'approved' };

test('approval of a never-signed-in owner sends a 7-day set-password link on the admin host', async () => {
  const { deps, sent, owner, queries } = makeDeps();
  const result = await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'approved', deps });

  assert.deepStrictEqual(queries[0], { _id: OWNER_ID, tenant: TENANT_ID });
  assert.strictEqual(owner.ttlUsed, INVITE_TTL_MS);
  assert.strictEqual(INVITE_TTL_MS, 7 * 24 * 60 * 60 * 1000);
  assert.strictEqual(owner.saved, 1);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].email, 'owner@acme.ng');
  assert.strictEqual(sent[0].businessName, 'Acme Drinks');
  assert.strictEqual(sent[0].approved, true);
  assert.strictEqual(sent[0].setupUrl, 'https://admin.drinksharbour.com/auth/reset-password/plain-token');
  assert.strictEqual(sent[0].signInUrl, 'https://admin.drinksharbour.com/signin');
  assert.strictEqual(sent[0].expiresInDays, 7);
  assert.deepStrictEqual(result, { email: 'owner@acme.ng', emailSent: true, setupLinkIncluded: true });
});

test('approval of an owner who already signed in sends no new password link', async () => {
  const owner = makeOwner({ lastLogin: new Date('2026-11-01') });
  const { deps, sent } = makeDeps({ owner });
  const result = await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'approved', deps });

  assert.strictEqual(owner.ttlUsed, null);
  assert.strictEqual(owner.saved, 0);
  assert.strictEqual(sent[0].setupUrl, null);
  assert.strictEqual(result.setupLinkIncluded, false);
  assert.strictEqual(result.emailSent, true);
});

test('a resend always includes a fresh link, even after a previous sign-in', async () => {
  const owner = makeOwner({ lastLogin: new Date('2026-11-01') });
  const { deps, sent } = makeDeps({ owner });
  const result = await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'resend', deps });

  assert.strictEqual(owner.ttlUsed, INVITE_TTL_MS);
  assert.ok(sent[0].setupUrl.endsWith('/auth/reset-password/plain-token'));
  assert.strictEqual(result.setupLinkIncluded, true);
});

test('a failed email is reported, not thrown', async () => {
  const { deps } = makeDeps({ emailFails: true });
  const result = await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'approved', deps });
  assert.strictEqual(result.emailSent, false);
  assert.strictEqual(result.email, 'owner@acme.ng');
});

test('a tenant with no owner account reports no_owner and sends nothing', async () => {
  const { deps, sent } = makeDeps({ owner: null });
  const result = await sendTenantOwnerAccess({
    tenant: { ...approvedTenant, admin: undefined },
    reason: 'approved',
    deps,
  });
  assert.strictEqual(sent.length, 0);
  assert.deepStrictEqual(result, { email: null, emailSent: false, setupLinkIncluded: false, reason: 'no_owner' });
});

test('without tenant.admin the owner is looked up by tenant and owner role', async () => {
  const { deps, queries } = makeDeps();
  await sendTenantOwnerAccess({ tenant: { ...approvedTenant, admin: undefined }, reason: 'resend', deps });
  assert.deepStrictEqual(queries[0], { tenant: TENANT_ID, role: 'tenant_owner' });
});

test('the token is URL-encoded into the link', async () => {
  const owner = makeOwner({ generatePasswordResetToken() { return 'a/b c'; } });
  const { deps, sent } = makeDeps({ owner });
  await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'resend', deps });
  assert.ok(sent[0].setupUrl.endsWith('/auth/reset-password/a%2Fb%20c'));
});

test('adminBaseUrl prefers ADMIN_URL, then NEXT_PUBLIC_ADMIN_URL, then the production admin host', () => {
  assert.strictEqual(adminBaseUrl({ ADMIN_URL: 'http://localhost:3000/' }), 'http://localhost:3000');
  assert.strictEqual(adminBaseUrl({ NEXT_PUBLIC_ADMIN_URL: 'https://a.example' }), 'https://a.example');
  assert.strictEqual(adminBaseUrl({}), 'https://admin.drinksharbour.com');
});

test('a mailer that returns success:false (not a throw) counts as not sent', async () => {
  const { deps } = makeDeps();
  deps.emailService.sendTenantOwnerAccessEmail = async () => ({ success: false, error: 'Mail transport unavailable' });
  const result = await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'approved', deps });
  assert.strictEqual(result.emailSent, false);
});

test('an email only logged in dev mode or suppressed is not reported as sent', async () => {
  for (const messageId of ['dev-mode', 'suppressed']) {
    const { deps } = makeDeps();
    deps.emailService.sendTenantOwnerAccessEmail = async () => ({ success: true, messageId });
    const result = await sendTenantOwnerAccess({ tenant: approvedTenant, reason: 'approved', deps });
    assert.strictEqual(result.emailSent, false, messageId);
  }
});
