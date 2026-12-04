// server/services/tenantOwnerAccess.service.js
//
// One way to tell a tenant owner how to get into the admin dashboard:
// on approval, when a platform admin creates the tenant, and on "Resend invite".
//
// The link is a password-reset token on the ADMIN host
// (`/auth/reset-password/<token>`), because owners work in the admin app, not
// the storefront. Invites live 7 days — an approval email is not read within
// the 1-hour window an ordinary "forgot password" uses.

const { normalizeUrl } = require('../utils/frontendUrl');

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_TTL_DAYS = INVITE_TTL_MS / (24 * 60 * 60 * 1000);
const PRODUCTION_ADMIN_URL = 'https://admin.drinksharbour.com';
const UNDELIVERED_IDS = new Set(['dev-mode', 'suppressed']);

/** Base URL of the admin app. Never the storefront: it has no owner sign-in. */
function adminBaseUrl(env = process.env) {
  return normalizeUrl(env.ADMIN_URL) || normalizeUrl(env.NEXT_PUBLIC_ADMIN_URL) || PRODUCTION_ADMIN_URL;
}

async function findOwner(User, tenant) {
  if (tenant.admin) {
    const adminId = tenant.admin._id || tenant.admin;
    return User.findOne({ _id: adminId, tenant: tenant._id });
  }
  return User.findOne({ tenant: tenant._id, role: 'tenant_owner' });
}

/**
 * @param {object} args
 * @param {object} args.tenant   Tenant doc (needs _id, admin, name, slug, status)
 * @param {'approved'|'created'|'resend'} args.reason
 *   'approved' skips the password link for an owner who has already signed in.
 * @returns {Promise<{email: string|null, emailSent: boolean, setupLinkIncluded: boolean, reason?: string}>}
 *   Never throws on email failure — the caller reports it so an admin can resend.
 */
async function sendTenantOwnerAccess({ tenant, reason, deps = {} }) {
  const User = deps.User || require('../models/User');
  const emailService = deps.emailService || require('./email.service');
  const base = adminBaseUrl(deps.env || process.env);

  const owner = await findOwner(User, tenant);
  if (!owner) {
    return { email: null, emailSent: false, setupLinkIncluded: false, reason: 'no_owner' };
  }

  const includeSetupLink = reason !== 'approved' || !owner.lastLogin;
  let setupUrl = null;
  if (includeSetupLink) {
    const token = owner.generatePasswordResetToken(INVITE_TTL_MS);
    await owner.save();
    setupUrl = `${base}/auth/reset-password/${encodeURIComponent(token)}`;
  }

  // sendEmail reports failure as { success:false } rather than throwing, and
  // "sends" in dev mode / to suppressed recipients without delivering anything.
  let emailSent = false;
  try {
    const result = await emailService.sendTenantOwnerAccessEmail({
      email: owner.email,
      firstName: owner.firstName,
      businessName: tenant.name,
      slug: tenant.slug,
      approved: tenant.status === 'approved',
      setupUrl,
      signInUrl: `${base}/signin`,
      expiresInDays: INVITE_TTL_DAYS,
    });
    emailSent = result?.success !== false && !UNDELIVERED_IDS.has(result?.messageId);
  } catch (err) {
    console.error('[TenantOwnerAccess] Failed to send owner access email:', err.message);
  }

  return { email: owner.email, emailSent, setupLinkIncluded: includeSetupLink };
}

module.exports = { sendTenantOwnerAccess, adminBaseUrl, INVITE_TTL_MS };
