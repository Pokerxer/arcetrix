// services/user.service.js

const { escapeRegex } = require('../utils/escapeRegex');
const User = require('../models/User');
const { platformIdentity, customerIdentity } = require('../utils/customerIdentity');
const Role = require('../models/Role');
const Tenant = require('../models/Tenant'); // Changed from '../models/tenant' to '../models/Tenant' for consistency
const RefreshToken = require('../models/RefreshToken');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { NotFoundError, ValidationError, AuthorizationError, ForbiddenError } = require('../utils/errors');
const mongoose = require('mongoose');
const emailService = require('./email.service');
const verificationService = require('./verification.service');
const { publicMarketplaceUrl } = require('../utils/frontendUrl');

/**
 * Register a new user (public self-registration).
 *
 * Public self-registration always produces a customer.
 *
 * This is deliberately NOT caller-controlled: `POST /api/users/register` is an
 * unauthenticated endpoint, so honouring a `role` from the request body let
 * anyone mint a platform super admin with a single curl. Elevated roles are
 * created only through createUserAsAdmin(), behind authentication.
 *
 * A caller-supplied `role` is ignored rather than rejected, so existing
 * storefront clients that pass `role: 'customer'` explicitly keep working.
 */
const PUBLIC_REGISTRATION_ROLE = 'customer';

const registerUser = async (userData, options = {}) => {
  const { ipAddress, userAgent } = options;
  const {
    email,
    password,
    firstName,
    lastName,
    phoneNumber,
    dateOfBirth,
  } = userData;

  const role = PUBLIC_REGISTRATION_ROLE;

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new ValidationError('Please provide a valid email address');
  }

  // Check if user already exists
  const existingUser = await User.findOne({ email: email.toLowerCase(), ...platformIdentity() });
  if (existingUser) {
    throw new ValidationError('User with this email already exists');
  }

  // Validate password strength
  if (password.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long');
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
  if (!passwordRegex.test(password)) {
    throw new ValidationError(
      'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
    );
  }

  // No tenant_admin branch here: public registration is customer-only, so the
  // tenant validation that used to guard it is unreachable. Tenant-scoped roles
  // are created through createUserAsAdmin(), which carries that check.

  // Hash password
  const passwordHash = await bcrypt.hash(password, 12);

  // Prepare user data
  const newUserData = {
    email: email.toLowerCase(),
    passwordHash,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    displayName: `${firstName.trim()} ${lastName.trim()}`,
    phone: phoneNumber,
    role,
    status: 'active',
    isEmailVerified: false,
    isAgeVerified: false,
  };

  // Tenant customers register through the API-key-authoritative storefront route.

  // Add date of birth if provided
  if (dateOfBirth) {
    newUserData.dateOfBirth = new Date(dateOfBirth);
  }

  // Create user
  const user = await User.create(newUserData);

  // Referral (best-effort). A referral problem must NEVER fail a registration —
  // every branch here swallows into a log line.
  if (userData.referralCode) {
    try {
      const { createReferralOnSignup } = require('./referral.service');
      const r = await createReferralOnSignup({
        refereeId: user._id,
        code: userData.referralCode,
      });
      console.log(r.ok
        ? `✅ Referral recorded for ${user.email} (code ${userData.referralCode})`
        : `ℹ️ Referral not recorded for ${user.email}: ${r.reason}`);
    } catch (refErr) {
      console.error('❌ Referral signup hook failed:', refErr.message);
    }
  }

  // Generate a 6-digit verification code and email it to the user.
  // The code is stored in the verification service (in-memory; TODO: Redis)
  // keyed by email, with a 10-minute expiry and a 3-attempt cap.
  const verificationCode = verificationService.generateVerificationCode();
  verificationService.storeVerificationCode(user.email, verificationCode);
  try {
    await emailService.sendEmailVerificationEmail({
      email: user.email,
      firstName: user.firstName,
      code: verificationCode,
    });
  } catch (err) {
    console.error('Failed to send verification email:', err.message);
  }

  // Registration issues a refresh token for the same reason login does: without
  // one the session is a single 7-day access token with no renewal path. The
  // mobile client's apiFetch short-circuits on a null refreshToken, so it would
  // return the eventual 401 raw and never signal expiry.
  const refreshTokenObj = generateRefreshToken(user);
  await RefreshToken.store({
    jti: refreshTokenObj.jti,
    tokenHash: hashToken(refreshTokenObj.token),
    userId: user._id,
    tenantId: user.tenant || undefined,
    expiresAt: refreshTokenObj.expiresAt,
    userAgent: userAgent || undefined,
    ipAddress: ipAddress || undefined,
  });
  const token = generateAuthToken(user, refreshTokenObj.jti);

  // Remove sensitive data
  const userResponse = sanitizeUser(user.toObject());

  return {
    user: userResponse,
    token,
    refreshToken: refreshTokenObj.token,
    requiresEmailVerification: true,
    message: 'User registered successfully. A 6-digit verification code has been sent to your email.',
  };
};

/**
 * Create a user with a caller-chosen role, on behalf of an authenticated actor.
 *
 * This is the only path that produces an elevated account — public
 * registration is customer-only. The privilege rules live here rather than in
 * the route guard alone so they still hold if the route is ever relaxed.
 *
 * Returns the created user and no token: this is administration, not a login,
 * and the actor must never receive a session for the account they just made.
 */
const ASSIGNABLE_ROLES = ['customer', 'tenant_staff', 'tenant_owner', 'tenant_admin', 'admin', 'super_admin'];
const ROLES_THAT_MAY_CREATE_USERS = ['admin', 'super_admin'];

const createUserAsAdmin = async (userData, actor) => {
  const {
    email,
    password,
    firstName,
    lastName,
    phoneNumber,
    role,
    tenant,
    dateOfBirth,
  } = userData;

  if (!actor || !ROLES_THAT_MAY_CREATE_USERS.includes(actor.role)) {
    throw new AuthorizationError('You are not permitted to create users');
  }

  if (!ASSIGNABLE_ROLES.includes(role)) {
    throw new ValidationError('Invalid role');
  }

  // Only a super admin may mint another super admin. Without this an `admin`
  // could escalate itself sideways by creating a super admin account.
  if (role === 'super_admin' && actor.role !== 'super_admin') {
    throw new AuthorizationError('Only a super admin can create another super admin');
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new ValidationError('Please provide a valid email address');
  }

  const existingUser = await User.findOne({ email: email.toLowerCase(), ...(role === 'customer' && tenant ? customerIdentity(tenant) : platformIdentity()) });
  if (existingUser) {
    throw new ValidationError('User with this email already exists');
  }

  if (!password || password.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long');
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
  if (!passwordRegex.test(password)) {
    throw new ValidationError(
      'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
    );
  }

  // Tenant-scoped roles are meaningless without a tenant to scope them to.
  if (role === 'tenant_admin' || role === 'tenant_owner' || role === 'tenant_staff') {
    if (!tenant) {
      throw new ValidationError(`Tenant is required for the ${role} role`);
    }

    const tenantExists = await Tenant.findById(tenant);
    if (!tenantExists) {
      throw new NotFoundError('Tenant not found');
    }

    if (tenantExists.status !== 'approved') {
      throw new ValidationError('Tenant is not approved yet');
    }
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const newUserData = {
    email: email.toLowerCase(),
    passwordHash,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    displayName: `${firstName.trim()} ${lastName.trim()}`,
    phoneNumber,
    role,
    status: 'active',
    // Created by a trusted administrator, so the email need not be re-proved.
    isEmailVerified: true,
    isAgeVerified: false,
    createdBy: actor._id,
  };

  if (tenant) {
    newUserData.tenant = tenant;
  }

  if (dateOfBirth) {
    newUserData.dateOfBirth = new Date(dateOfBirth);
  }

  const user = await User.create(newUserData);

  return {
    user: sanitizeUser(user.toObject()),
    message: 'User created successfully',
  };
};

async function platformLoginAccount(email, legacyEmail) {
  const exactEmail = email.trim().toLowerCase();
  const lookup = address => User.findOne({ email: address, ...platformIdentity() }).select('+passwordHash');
  const account = await lookup(exactEmail);
  if (account || !legacyEmail || legacyEmail === exactEmail) return account;
  return lookup(legacyEmail);
}

/**
 * Login user
 */
const loginUser = async (email, password, options = {}) => {
  const { ipAddress, userAgent, legacyEmail } = options;
  const user = await platformLoginAccount(email, legacyEmail);
  if (!user?.passwordHash) {
    throw new ValidationError('Invalid email or password');
  }

  await user.populate('tenant', 'name slug status subscriptionStatus logo primaryColor');

  // Check if account is locked
  if (user.accountLockedUntil && user.accountLockedUntil > new Date()) {
    const minutesLeft = Math.ceil((user.accountLockedUntil - new Date()) / 60000);
    throw new AuthorizationError(
      `Account is locked due to multiple failed login attempts. Try again in ${minutesLeft} minute${minutesLeft > 1 ? 's' : ''}.`
    );
  }

  // Check password
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    // Increment failed login attempts
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    user.lastFailedLogin = new Date();

    // Lock account after 5 failed attempts
    const security = require('./accountSecurity.service');
    if (user.failedLoginAttempts >= 5) {
      user.accountLockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
      await user.save();
      await security.recordSecurityEvent(user, security.SECURITY_ACTIONS.ACCOUNT_LOCKED, { ipAddress, userAgent, result: 'failure' });
      throw new AuthorizationError(
        'Account locked due to multiple failed login attempts. Please try again in 15 minutes or reset your password.'
      );
    }

    await user.save();
    await security.recordSecurityEvent(user, security.SECURITY_ACTIONS.SIGN_IN_FAILED, { ipAddress, userAgent, result: 'failure' });
    throw new ValidationError('Invalid email or password');
  }

  // Check account status
  if (user.status === 'suspended') {
    const reason = user.suspendedReason ? ` Reason: ${user.suspendedReason}` : '';
    throw new AuthorizationError(`Your account has been suspended.${reason} Please contact support.`);
  }

  if (user.status === 'inactive') {
    throw new AuthorizationError('Your account is inactive. Please contact support to reactivate.');
  }

  if (user.status === 'deleted') {
    throw new AuthorizationError('This account has been deleted.');
  }

  // Check tenant status for tenant_admin
  if (user.role === 'tenant_admin' && user.tenant) {
    if (user.tenant.status !== 'approved') {
      throw new AuthorizationError('Your tenant account is not approved yet. Please wait for admin approval.');
    }
    if (!['active', 'trialing'].includes(user.tenant.subscriptionStatus)) {
      throw new AuthorizationError('Your tenant subscription is not active. Please renew your subscription.');
    }
  }

  // Reset failed login attempts
  user.failedLoginAttempts = 0;
  user.accountLockedUntil = null;
  user.lastLogin = new Date();
  user.lastLoginIp = ipAddress;
  user.lastLoginUserAgent = userAgent;
  await user.save();

  // ── MFA challenge ──────────────────────────────────────────────────────────
  // If the user has MFA enabled, do NOT issue access/refresh tokens yet.
  // Instead, issue a short-lived pending-mfa token that the client uses to
  // call POST /api/users/mfa/verify with their TOTP/backup code. On success,
  // completeMfaLogin() issues the full access + refresh tokens.
  if (user.mfaEnabled) {
    const pendingMfaToken = jwt.sign(
      { userId: user._id.toString(), type: 'pending_mfa', jti: crypto.randomUUID() },
      process.env.JWT_SECRET,
      { expiresIn: '5m' }
    );
    const userResponse = sanitizeUser(user.toObject());
    return {
      user: userResponse,
      mfaRequired: true,
      pendingMfaToken,
      message: 'MFA verification required. Please enter your authenticator code.',
    };
  }

  // Create + persist refresh token (with jti for revocation/rotation). The
  // access token carries its jti as `sid` so the session list can mark it.
  const refreshTokenObj = generateRefreshToken(user);
  const token = generateAuthToken(user, refreshTokenObj.jti);
  await RefreshToken.store({
    jti: refreshTokenObj.jti,
    tokenHash: hashToken(refreshTokenObj.token),
    userId: user._id,
    tenantId: user.tenant || undefined,
    expiresAt: refreshTokenObj.expiresAt,
    userAgent: userAgent || undefined,
    ipAddress: ipAddress || undefined,
  });
  {
    const security = require('./accountSecurity.service');
    await security.recordSecurityEvent(user, security.SECURITY_ACTIONS.SIGN_IN, { ipAddress, userAgent });
  }

  // Remove sensitive data
  const userResponse = sanitizeUser(user.toObject());

  return {
    user: userResponse,
    token,
    refreshToken: refreshTokenObj.token,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  };
};

/**
 * Complete MFA login — called after a successful TOTP/backup code verification.
 * Issues the full access + refresh tokens (the second half of the MFA login flow).
 */
const completeMfaLogin = async (userId, options = {}) => {
  const { ipAddress, userAgent } = options;
  const user = await User.findById(userId)
    .populate('tenant', 'name slug status subscriptionStatus logo primaryColor');
  if (!user) throw new NotFoundError('User not found');
  if (user.role === 'customer' && user.tenant) throw new AuthorizationError('Sign in through your store');

  // Update login metadata (the pending-mfa phase already updated lastLogin, but
  // we refresh the timestamp to mark the actual successful login completion)
  user.lastLogin = new Date();
  user.lastLoginIp = ipAddress || user.lastLoginIp;
  user.lastLoginUserAgent = userAgent || user.lastLoginUserAgent;
  await user.save();

  const refreshTokenObj = generateRefreshToken(user);
  const token = generateAuthToken(user, refreshTokenObj.jti);
  await RefreshToken.store({
    jti: refreshTokenObj.jti,
    tokenHash: hashToken(refreshTokenObj.token),
    userId: user._id,
    tenantId: user.tenant || undefined,
    expiresAt: refreshTokenObj.expiresAt,
    userAgent: userAgent || undefined,
    ipAddress: ipAddress || undefined,
  });
  {
    const security = require('./accountSecurity.service');
    await security.recordSecurityEvent(user, security.SECURITY_ACTIONS.SIGN_IN, { ipAddress, userAgent, detail: 'with two-factor code' });
  }

  const userResponse = sanitizeUser(user.toObject());
  return {
    user: userResponse,
    token,
    refreshToken: refreshTokenObj.token,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  };
};

/**
 * Refresh authentication token
 * - Verifies the refresh token signature + type claim
 * - Checks the RefreshToken collection for revocation
 * - Rotates: revokes the old refresh token, issues a new one
 * - Rejects if user is not active or token is revoked
 */
// `client` = { ipAddress, userAgent } from utils/clientContext (display only).
const refreshAuthToken = async (refreshToken, client) => {
  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);

    // Verify type claim — access tokens must NOT be usable as refresh tokens
    if (decoded.type !== 'refresh') {
      throw new AuthorizationError('Invalid token type — expected refresh token');
    }

    // Check the RefreshToken collection for revocation / expiry
    if (!decoded.jti) {
      throw new AuthorizationError('Invalid refresh token — missing jti');
    }

    const storedToken = await RefreshToken.findActive(decoded.jti);
    if (!storedToken) {
      throw new AuthorizationError('Refresh token has been revoked or expired');
    }

    // Verify the token hash matches (defense-in-depth against jti reuse with different payloads)
    const expectedHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    if (storedToken.tokenHash !== expectedHash) {
      throw new AuthorizationError('Invalid refresh token');
    }

    const user = await User.findById(decoded.userId)
      .populate('tenant', 'name slug status subscriptionStatus');

    if (user?.role === 'customer' && user.tenant) throw new AuthorizationError('Sign in through your store');
    if (!user) {
      throw new NotFoundError('User not found');
    }

    if (user.status !== 'active') {
      // Revoke the refresh token if the account is suspended
      await RefreshToken.revoke(decoded.jti, null, 'account_suspended');
      throw new AuthorizationError('Account is not active');
    }

    // ── Rotation: revoke the old refresh token, issue a new one ─────────────
    const sessionId = storedToken.sessionId || storedToken.jti;
    const newToken = generateAuthToken(user, sessionId);
    const newRefreshObj = generateRefreshToken(user);

    // Store the new refresh token (same sign-in, so same sessionId)
    await RefreshToken.store({
      sessionId,
      jti: newRefreshObj.jti,
      tokenHash: hashToken(newRefreshObj.token),
      userId: user._id,
      tenantId: user.tenant?._id || user.tenant || undefined,
      expiresAt: newRefreshObj.expiresAt,
      userAgent: client?.userAgent || undefined,
      ipAddress: client?.ipAddress || undefined,
    });

    // Mark the old refresh token as rotated (revokes it)
    await RefreshToken.markRotated(decoded.jti, newRefreshObj.jti);

    return {
      token: newToken,
      refreshToken: newRefreshObj.token,
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    };
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      throw new AuthorizationError('Invalid or expired refresh token');
    }
    throw error;
  }
};

/**
 * Get all users with filtering and pagination
 */
const getAllUsers = async (queryParams = {}) => {
  const {
    page = 1,
    limit = 20,
    sortBy = 'createdAt',
    order = 'desc',
    
    // Filters
    role,
    status,
    tenant,
    isEmailVerified,
    isAgeVerified,
    search,
    createdAfter,
    createdBefore,
    lastLoginAfter,
    lastLoginBefore,
  } = queryParams;

  const skip = (page - 1) * limit;

  // Build query
  const query = {};

  if (role) {
    query.role = Array.isArray(role) ? { $in: role } : role;
  }

  if (status) {
    query.status = Array.isArray(status) ? { $in: status } : status;
  }

  if (tenant) {
    query.tenant = tenant;
  }

  if (isEmailVerified !== undefined) {
    query.isEmailVerified = isEmailVerified === 'true' || isEmailVerified === true;
  }

  if (isAgeVerified !== undefined) {
    query.isAgeVerified = isAgeVerified === 'true' || isAgeVerified === true;
  }

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), 'i');
    query.$or = [
      { email: searchRegex },
      { firstName: searchRegex },
      { lastName: searchRegex },
      { displayName: searchRegex },
      { phoneNumber: searchRegex },
    ];
  }

  // Date filters
  if (createdAfter || createdBefore) {
    query.createdAt = {};
    if (createdAfter) query.createdAt.$gte = new Date(createdAfter);
    if (createdBefore) query.createdAt.$lte = new Date(createdBefore);
  }

  if (lastLoginAfter || lastLoginBefore) {
    query.lastLogin = {};
    if (lastLoginAfter) query.lastLogin.$gte = new Date(lastLoginAfter);
    if (lastLoginBefore) query.lastLogin.$lte = new Date(lastLoginBefore);
  }

  // Build sort
  const sortOrder = order === 'asc' ? 1 : -1;
  const sort = { [sortBy]: sortOrder };

  // Execute query
  const [users, total] = await Promise.all([
    User.find(query)
      .populate('tenant', 'name slug logo city state country primaryColor')
      .select('-passwordHash -emailVerificationToken -passwordResetToken -emailVerificationExpires -passwordResetExpires')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .lean(),
    User.countDocuments(query),
  ]);

  // Enrich users with computed data
  const enrichedUsers = users.map(user => enrichUserData(user));

  // Calculate pagination
  const totalPages = Math.ceil(total / limit);

  // Get statistics
  const stats = await getUserStatistics(query);

  return {
    users: enrichedUsers,
    pagination: {
      currentPage: parseInt(page),
      totalPages,
      totalResults: total,
      resultsPerPage: parseInt(limit),
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
    stats,
  };
};

/**
 * Get user by ID
 */
const getUserById = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ValidationError('Invalid user ID format');
  }

  const user = await User.findById(userId)
    .populate('tenant', 'name slug logo city state country revenueModel primaryColor')
    .select('-passwordHash -emailVerificationToken -passwordResetToken -emailVerificationExpires -passwordResetExpires')
    .lean();

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return enrichUserData(user);
};

/**
 * Get user by email
 */
const getUserByEmail = async (email, tenantId = null) => {
  const user = await User.findOne({ email: email.toLowerCase(), ...(tenantId ? customerIdentity(tenantId) : platformIdentity()) })
    .populate('tenant', 'name slug logo')
    .select('-passwordHash -emailVerificationToken -passwordResetToken')
    .lean();

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return enrichUserData(user);
};

/**
 * Find user by email (returns null if not found)
 * @param {string} email - User email
 * @returns {Object|null} User object or null
 */
const findUserByEmail = async (email) => {
  const user = await User.findOne({ email: email.toLowerCase(), ...platformIdentity() })
    .select('_id email')
    .lean();
  
  return user || null;
};

/**
 * Update user
 */
// Fields PUT /api/users/:id (and bulk update) may write. Authority fields
// (role/status/tenant/customRole/verification) are further gated by role below.
const ADMIN_EDITABLE_USER_FIELDS = new Set([
  'firstName', 'lastName', 'displayName', 'email', 'phone', 'avatar',
  'dateOfBirth', 'language', 'preferredCurrency',
  'role', 'status', 'isEmailVerified', 'isAgeVerified', 'tenant', 'customRole', 'isActive',
]);

const updateUser = async (userId, updateData, requestingUserId, requestingUserRole) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ValidationError('Invalid user ID format');
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Authorization check
  const isSelf = userId === requestingUserId.toString();
  const isAdmin = ['admin', 'super_admin'].includes(requestingUserRole);
  const isTenantAdmin = requestingUserRole === 'tenant_admin';

  if (!isSelf && !isAdmin && !isTenantAdmin) {
    throw new AuthorizationError('You are not authorized to update this user');
  }

  // Tenant admins can only update users in their tenant
  if (isTenantAdmin && !isAdmin) {
    const requestingUser = await User.findById(requestingUserId);
    if (!requestingUser.tenant || user.tenant?.toString() !== requestingUser.tenant?.toString()) {
      throw new AuthorizationError('You can only update users in your tenant');
    }
  }

  // Fields that only admins can update (customRole refines an admin's
  // permissions; see the block below for its validation)
  const adminOnlyFields = ['role', 'status', 'isEmailVerified', 'isAgeVerified', 'tenant', 'customRole'];
  
  if (!isAdmin) {
    adminOnlyFields.forEach(field => {
      if (updateData[field] !== undefined) {
        delete updateData[field];
      }
    });
  }

  // Prevent role escalation
  if (updateData.role && !isAdmin) {
    delete updateData.role;
  }

  // Only a super admin may grant a platform-admin role, edit a super admin, or
  // change their own authority (mirrors createUserAsAdmin). Without this an
  // `admin` could promote itself — or anyone — to super_admin via PUT /:id.
  const isSuperAdmin = requestingUserRole === 'super_admin';
  if (!isSuperAdmin) {
    if (updateData.role !== undefined && ['admin', 'super_admin'].includes(updateData.role)) {
      throw new ForbiddenError('Only a super admin can grant an admin or super admin role');
    }
    if (user.role === 'super_admin') {
      throw new ForbiddenError('Only a super admin can modify a super admin account');
    }
    if (isSelf && ['role', 'tenant', 'customRole', 'status'].some((f) => updateData[f] !== undefined)) {
      throw new ForbiddenError('You cannot change your own role, tenant, custom role or status');
    }
  }

  // Super admin cannot be changed by anyone
  if (user.role === 'super_admin' && updateData.role && updateData.role !== 'super_admin') {
    throw new AuthorizationError('Cannot modify super admin role');
  }

  // Custom access-control role (models/Role.js) — platform-shelf refinement
  // for platform admins. Only `admin` targets may hold one; super_admin's
  // capabilities are fixed by policy, same as tenant_owner's on the tenant
  // surface. Non-admin callers never reach this block: 'customRole' was
  // stripped from their payload with the other admin-only fields above.
  if (updateData.customRole !== undefined) {
    if (user.role !== 'admin') {
      throw new ValidationError(
        'Custom roles can only be assigned to platform admins (never super_admin)'
      );
    }
    const requested = updateData.customRole;
    if (requested !== null) {
      const role = await Role.findById(requested);
      if (!role || role.scope !== 'platform') {
        throw new ValidationError('Unknown platform custom role');
      }
      updateData.customRole = role._id;
    }
  }

  // Don't allow updating sensitive fields directly
  const protectedFields = [
    'venueDeniedActions',
    'platformContactNotes',
    'marketplacePaymentLink',
    'shopInterestSync',
    'passwordHash',
    'loginScope',
    'emailVerificationToken',
    'passwordResetToken',
    'failedLoginAttempts',
    'accountLockedUntil',
    'emailVerificationExpires',
    'passwordResetExpires',
  ];
  
  protectedFields.forEach(field => delete updateData[field]);

  // Allowlist (not a denylist): anything else — wallet/loyalty balances, MFA
  // state, POS permissions, HR record — must change only through its own
  // service, never through a generic user PUT. Reject so callers see it.
  const rejected = Object.keys(updateData)
    .filter((key) => updateData[key] !== undefined && !ADMIN_EDITABLE_USER_FIELDS.has(key));
  if (rejected.length) {
    throw new ValidationError(`These fields cannot be updated here: ${rejected.join(', ')}`);
  }

  // Update email
  if (updateData.email && updateData.email !== user.email) {
    const emailExists = await User.findOne({ 
      email: updateData.email.toLowerCase(),
      ...(user.role === 'customer' && user.tenant ? customerIdentity(user.tenant) : platformIdentity()),
      _id: { $ne: userId },
    });
    
    if (emailExists) {
      throw new ValidationError('Email is already in use');
    }
    
    user.email = updateData.email.toLowerCase();
    user.isEmailVerified = false;
    
    // Generate new verification token
    const verificationToken = user.generateEmailVerificationToken();
    // TODO: Send verification email
  }

  // Update phone number
  if (updateData.phoneNumber && updateData.phoneNumber !== user.phoneNumber) {
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    if (!phoneRegex.test(updateData.phoneNumber)) {
      throw new ValidationError('Invalid phone number format');
    }
  }

  // Update other fields
  Object.keys(updateData).forEach(key => {
    if (updateData[key] !== undefined && key !== 'email' && !key.startsWith('shopInterestSync.')) {
      user[key] = updateData[key];
    }
  });

  // Update display name if first or last name changed
  if (updateData.firstName || updateData.lastName) {
    user.displayName = `${updateData.firstName || user.firstName} ${updateData.lastName || user.lastName}`;
  }

  // Track who updated
  user.updatedBy = requestingUserId;

  await user.save();

  // Populate and return
  await user.populate('tenant', 'name slug logo city state');

  return sanitizeUser(user.toObject());
};

/**
 * Delete user
 */
const deleteUser = async (userId, requestingUserRole) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ValidationError('Invalid user ID format');
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Don't allow deleting super admin
  if (user.role === 'super_admin') {
    throw new AuthorizationError('Cannot delete super admin account');
  }

  // Soft delete - mark as deleted
  user.status = 'deleted';
  user.deletedAt = new Date();
  user.shopInterestSync = undefined;
  user.markModified('shopInterestSync');
  await user.save();

  // For hard delete, uncomment below:
  // await user.deleteOne();

  return {
    message: 'User deleted successfully',
    user: {
      _id: user._id,
      email: user.email,
      name: user.displayName,
    },
  };
};

/**
 * Permanently delete user (hard delete)
 */
const permanentlyDeleteUser = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ValidationError('Invalid user ID format');
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.role === 'super_admin') {
    throw new AuthorizationError('Cannot delete super admin account');
  }

  // Hard delete
  await user.deleteOne();

  return {
    message: 'User permanently deleted',
    userId: user._id,
  };
};

/**
 * Change password
 */
const PASSWORD_STRENGTH = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
const MAX_PASSWORD_FAILURES = 5;
const PASSWORD_LOCK_MS = 15 * 60 * 1000;

function assertPasswordStrength(newPassword) {
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long');
  }
  if (newPassword.length > 128) {
    throw new ValidationError('Password cannot exceed 128 characters');
  }
  if (!PASSWORD_STRENGTH.test(newPassword)) {
    throw new ValidationError(
      'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
    );
  }
}

/**
 * Re-prove the signed-in user's password before a sensitive self-service
 * change (password change, MFA enable/disable). Wrong guesses count toward the
 * same 5-strike / 15-minute lockout as login, so a stolen session cannot
 * brute-force the password. Returns the user doc with +passwordHash.
 */
const verifyOwnPassword = async (userId, currentPassword, select = '+passwordHash') => {
  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new ValidationError('Current password is required');
  }
  if (currentPassword.length > 128) {
    throw new ValidationError('Password cannot exceed 128 characters');
  }
  const user = await User.findById(userId).select(select);
  if (!user) throw new NotFoundError('User not found');

  // Accounts created by invite/checkout may have no password yet; bcrypt
  // would throw on an undefined hash (500).
  if (!user.passwordHash) {
    throw new ValidationError('This account has no password yet. Use "Forgot password" to set one.');
  }
  if (user.accountLockedUntil && user.accountLockedUntil > new Date()) {
    throw new ForbiddenError('Too many incorrect password attempts. Try again later or reset your password.');
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    user.lastFailedLogin = new Date();
    if (user.failedLoginAttempts >= MAX_PASSWORD_FAILURES) {
      user.accountLockedUntil = new Date(Date.now() + PASSWORD_LOCK_MS);
    }
    await user.save();
    throw new ValidationError('Current password is incorrect');
  }
  return user;
};

const changePassword = async (userId, currentPassword, newPassword) => {
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    throw new ValidationError('Please provide current password and new password');
  }
  assertPasswordStrength(newPassword);

  const user = await verifyOwnPassword(userId, currentPassword);

  // Check if new password is same as old
  const isSamePassword = await bcrypt.compare(newPassword, user.passwordHash);
  if (isSamePassword) {
    throw new ValidationError('New password must be different from current password');
  }

  // Hash new password
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordChangedAt = new Date();
  
  // Clear any account locks
  user.failedLoginAttempts = 0;
  user.accountLockedUntil = null;
  
  await user.save();

  // Revoke ALL refresh tokens for this user (force re-login on all devices)
  await RefreshToken.revokeAllForUser(userId, userId, 'password_change');
  // And retire every access token now, legacy ones (no iat precision games) included.
  const security = require('./accountSecurity.service');
  await security.bumpTokenVersion(userId);
  await security.recordSecurityEvent(user, security.SECURITY_ACTIONS.PASSWORD_CHANGED);

  return {
    message: 'Password changed successfully',
  };
};

/**
 * Request password reset
 */
const requestPasswordReset = async (email, { legacyEmail, redirect } = {}) => {
  const result = { message: 'If an account with that email exists, a password link has been sent.' };
  const user = await platformLoginAccount(email, legacyEmail);
  if (!user || user.status !== 'active') return result;

  const resetToken = user.generatePasswordResetToken();
  const saved = await User.updateOne({ ...platformIdentity(), _id: user._id, email: user.email, status: 'active' }, {
    $set: { passwordResetToken: user.passwordResetToken, passwordResetExpires: user.passwordResetExpires },
  });
  if (!saved.matchedCount) return result;

  // A customer opening the email on another device can resume their payment.
  const paymentPage = typeof redirect === 'string' &&
    /^\/my-account(?:\/pay\/[a-f0-9]{48})?$/.test(redirect) ? redirect : '/my-account';
  const resetUrl = new URL(publicMarketplaceUrl('/reset-password'));
  resetUrl.searchParams.set('token', resetToken);
  if (user.role === 'customer') resetUrl.searchParams.set('redirect', paymentPage);

  try {
    await emailService.sendPasswordResetEmail({
      email: user.email, firstName: user.firstName, resetToken,
      resetUrl: user.role === 'customer' ? resetUrl.href : undefined,
      setup: user.role === 'customer' && !user.passwordHash,
    });
  } catch (err) {
    console.error('Failed to send password reset email:', err.message);
  }
  return result;
};

/**
 * Reset password with token
 */
const resetPassword = async (resetToken, newPassword) => {
  // Validate new password
  if (newPassword.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long');
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
  if (!passwordRegex.test(newPassword)) {
    throw new ValidationError(
      'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
    );
  }

  // Hash token
  const hashedToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  // Find user with valid token
  const user = await User.findOne({
    ...platformIdentity(),
    status: 'active',
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() },
  }).select('+passwordHash');

  if (!user) {
    throw new ValidationError('Invalid or expired reset token');
  }

  // Check if new password is same as old
  const isSamePassword = user.passwordHash && await bcrypt.compare(newPassword, user.passwordHash);
  if (isSamePassword) {
    throw new ValidationError('New password must be different from your previous password');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const firstCustomerPassword = user.role === 'customer' && !user.passwordHash;
  const updated = await User.updateOne({
    ...platformIdentity(), _id: user._id, email: user.email, status: 'active',
    passwordResetToken: hashedToken, passwordResetExpires: { $gt: new Date() },
  }, {
    $set: {
      passwordHash, passwordChangedAt: new Date(), failedLoginAttempts: 0, accountLockedUntil: null,
      ...(firstCustomerPassword ? { isEmailVerified: true } : {}),
    },
    $unset: { passwordResetToken: '', passwordResetExpires: '' },
  });
  if (!updated.matchedCount) throw new ValidationError('Invalid or expired reset token');

  // Revoke ALL refresh tokens for this user (force re-login on all devices)
  await RefreshToken.revokeAllForUser(user._id, user._id, 'password_change');
  const security = require('./accountSecurity.service');
  await security.bumpTokenVersion(user._id);
  await security.recordSecurityEvent(user, security.SECURITY_ACTIONS.PASSWORD_CHANGED, { detail: 'reset by email link' });

  return {
    message: 'Password has been reset successfully. You can now login with your new password.',
  };
};

/**
 * Verify email with 6-digit code
 */
const verifyEmail = async (email, code) => {
  const normalizedEmail = email.toLowerCase();

  const result = verificationService.verifyCode(normalizedEmail, code);
  if (!result.valid) {
    throw new ValidationError(result.message);
  }

  const user = await User.findOne({ email: normalizedEmail, ...platformIdentity() });
  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.isEmailVerified) {
    throw new ValidationError('Email is already verified');
  }

  // Verify email
  user.isEmailVerified = true;
  user.emailVerifiedAt = new Date();
  await user.save();

  // The referee's coupon is minted HERE, not at signup: holding it until the
  // email is verified means farming costs a working inbox per fake account.
  try {
    const { qualifyReferral } = require('./referral.service');
    const q = await qualifyReferral({ refereeId: user._id });
    if (q.ok) console.log(`✅ Referral qualified — coupon ${q.coupon.code} for ${user.email}`);
  } catch (refErr) {
    console.error('❌ Referral qualify hook failed:', refErr.message);
  }

  return {
    message: 'Email verified successfully. You can now access all features.',
    user: {
      _id: user._id,
      email: user.email,
      isEmailVerified: user.isEmailVerified,
    },
  };
};

/**
 * Resend email verification (6-digit code)
 */
const resendEmailVerification = async (email) => {
  const normalizedEmail = email.toLowerCase();

  const user = await User.findOne({ email: normalizedEmail, ...platformIdentity() });

  if (!user) {
    // Don't reveal whether the user exists
    return { message: 'If an account with that email exists, a new verification code has been sent.' };
  }

  if (user.isEmailVerified) {
    throw new ValidationError('Email is already verified');
  }

  // Rate-limit resend: reject if a code is still within its validity window
  if (verificationService.hasPendingVerification(normalizedEmail)) {
    throw new ValidationError(
      'A verification code was recently sent. Please wait for it to expire (10 minutes) before requesting a new one.'
    );
  }

  const verificationCode = verificationService.generateVerificationCode();
  verificationService.storeVerificationCode(normalizedEmail, verificationCode);
  try {
    await emailService.sendEmailVerificationEmail({
      email: user.email,
      firstName: user.firstName,
      code: verificationCode,
    });
  } catch (err) {
    console.error('Failed to resend verification email:', err.message);
  }

  return {
    message: 'A new 6-digit verification code has been sent to your email address.',
  };
};

/**
 * Verify age
 */
const verifyAge = async (userId, dateOfBirth, verificationMethod = 'self_declaration', documentUrl = null) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.isAgeVerified) {
    throw new ValidationError('Age is already verified');
  }

  // Calculate age
  const birthDate = new Date(dateOfBirth);
  const today = new Date();
  
  // Validate date is not in future
  if (birthDate > today) {
    throw new ValidationError('Date of birth cannot be in the future');
  }

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  // Check minimum age (18 for alcoholic beverages)
  if (age < 18) {
    throw new ValidationError('You must be 18 or older to purchase alcoholic beverages');
  }

  // Validate verification method
  const validMethods = ['self_declaration', 'id_verification', 'third_party'];
  if (!validMethods.includes(verificationMethod)) {
    throw new ValidationError('Invalid verification method');
  }

  user.isAgeVerified = true;
  user.dateOfBirth = birthDate;
  user.ageVerificationMethod = verificationMethod;
  user.ageVerifiedAt = new Date();
  
  if (documentUrl) {
    user.ageVerificationDocument = documentUrl;
  }

  await user.save();

  return {
    message: 'Age verified successfully. You can now purchase alcoholic beverages.',
    user: {
      _id: user._id,
      isAgeVerified: user.isAgeVerified,
      ageVerifiedAt: user.ageVerifiedAt,
      age,
    },
  };
};

/**
 * Update user preferences
 */
// Kept for importers; the old body merged keys the schema does not declare,
// so strict mode silently dropped every one. Delegates to the allowlisted
// self-service implementation.
const updateUserPreferences = async (userId, preferences) =>
  require('./selfAccount.service').updateOwnPreferences({ _id: userId }, preferences);

/**
 * Get user profile (self)
 */
const getUserProfile = async (userId) => {
  const user = await User.findById(userId)
    .populate('tenant', 'name slug logo city state country primaryColor subscriptionStatus')
    .select('-passwordHash -emailVerificationToken -passwordResetToken -emailVerificationExpires -passwordResetExpires')
    .lean();

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return enrichUserData(user);
};

/**
 * Update user avatar
 */
const updateUserAvatar = async (userId, avatarUrl) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Validated with new URL() + https + host allowlist. The previous regex
  // backtracked exponentially (24 chars ≈ 3 s).
  const url = require('./selfAccount.service').parseAvatarUrl(avatarUrl);

  user.avatar = { url };
  await user.save();

  return {
    message: 'Avatar updated successfully',
    avatar: user.avatar,
  };
};

/**
 * Suspend user account
 */
const suspendUser = async (userId, reason, suspendedBy) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.role === 'super_admin') {
    throw new AuthorizationError('Cannot suspend super admin account');
  }

  if (user.status === 'suspended') {
    throw new ValidationError('User is already suspended');
  }

  user.status = 'suspended';
  user.suspendedAt = new Date();
  user.suspendedReason = reason || 'No reason provided';
  user.suspendedBy = suspendedBy;
  await user.save();

  // Revoke ALL refresh tokens for this user (immediately kills active sessions)
  await RefreshToken.revokeAllForUser(user._id, suspendedBy, 'account_suspended');

  return {
    message: 'User suspended successfully',
    user: {
      _id: user._id,
      email: user.email,
      status: user.status,
      suspendedAt: user.suspendedAt,
      suspendedReason: user.suspendedReason,
    },
  };
};

/**
 * Activate user account
 */
const activateUser = async (userId, activatedBy) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.status === 'active') {
    throw new ValidationError('User is already active');
  }

  user.status = 'active';
  user.suspendedAt = undefined;
  user.suspendedReason = undefined;
  user.suspendedBy = undefined;
  user.activatedBy = activatedBy;
  user.activatedAt = new Date();
  
  // Clear account locks
  user.failedLoginAttempts = 0;
  user.accountLockedUntil = null;
  
  await user.save();

  return {
    message: 'User activated successfully',
    user: {
      _id: user._id,
      email: user.email,
      status: user.status,
      activatedAt: user.activatedAt,
    },
  };
};

/**
 * Get users by tenant
 */
const getUsersByTenant = async (tenantId, options = {}) => {
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    throw new ValidationError('Invalid tenant ID format');
  }

  const { page = 1, limit = 20, role, status } = options;
  const skip = (page - 1) * limit;

  const query = { tenant: tenantId };
  
  if (role) {
    query.role = role;
  }
  
  if (status) {
    query.status = status;
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-passwordHash -emailVerificationToken -passwordResetToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean(),
    User.countDocuments(query),
  ]);

  const enrichedUsers = users.map(user => enrichUserData(user));

  return {
    users: enrichedUsers,
    pagination: {
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      totalResults: total,
      resultsPerPage: parseInt(limit),
    },
  };
};

/**
 * Get user activity log
 */
const getUserActivityLog = async (userId, options = {}) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ValidationError('Invalid user ID format');
  }

  const { page = 1, limit = 20 } = options;

  const user = await User.findById(userId).lean();
  
  if (!user) {
    throw new NotFoundError('User not found');
  }

  // This is a placeholder - in production, you'd have a separate ActivityLog model
  const activityLog = {
    userId: user._id,
    email: user.email,
    activities: [
      {
        type: 'login',
        timestamp: user.lastLogin,
        ipAddress: user.lastLoginIp,
        userAgent: user.lastLoginUserAgent,
      },
      {
        type: 'registration',
        timestamp: user.createdAt,
      },
      {
        type: 'email_verification',
        timestamp: user.emailVerifiedAt,
        verified: user.isEmailVerified,
      },
      {
        type: 'age_verification',
        timestamp: user.ageVerifiedAt,
        verified: user.isAgeVerified,
      },
    ].filter(activity => activity.timestamp),
  };

  return activityLog;
};

/**
 * Bulk update users
 */
const bulkUpdateUsers = async (userIds, updateData, requestingUserId, requestingUserRole) => {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new ValidationError('User IDs array is required');
  }

  // Validate all IDs
  const invalidIds = userIds.filter(id => !mongoose.Types.ObjectId.isValid(id));
  if (invalidIds.length > 0) {
    throw new ValidationError(`Invalid user IDs: ${invalidIds.join(', ')}`);
  }

  // Only admins can bulk update
  if (!['admin', 'super_admin'].includes(requestingUserRole)) {
    throw new AuthorizationError('Only administrators can perform bulk updates');
  }

  const isSuperAdmin = requestingUserRole === 'super_admin';

  // Defense-in-depth: strip sensitive fields at the service layer too
  // (controller already sanitizes, but never trust the caller)
  const adminOnlyFields = ['role', 'status', 'isEmailVerified', 'isAgeVerified', 'tenant'];
  if (!isSuperAdmin) {
    adminOnlyFields.forEach(f => delete updateData[f]);
  }
  const protectedFields = [
    'platformContactNotes', 'marketplacePaymentLink', 'shopInterestSync', 'passwordHash', 'posPinHash', 'emailVerificationToken', 'passwordResetToken',
    'failedLoginAttempts', 'accountLockedUntil', 'emailVerificationExpires',
    'passwordResetExpires',
  ];
  protectedFields.forEach(f => delete updateData[f]);
  Object.keys(updateData).forEach((f) => {
    if (!ADMIN_EDITABLE_USER_FIELDS.has(f) || f === 'email' || f === 'customRole') delete updateData[f];
  });

  // Build tenant-scoped filter for non-super_admin callers
  const baseFilter = {
    _id: { $in: userIds },
    role: { $ne: 'super_admin' },
  };

  let tenantScope = null;
  if (!isSuperAdmin) {
    const requestingUser = await User.findById(requestingUserId).select('tenant').lean();
    if (!requestingUser?.tenant) {
      throw new AuthorizationError('Tenant context required for bulk updates');
    }
    tenantScope = requestingUser.tenant;
    baseFilter.tenant = tenantScope;
  }

  // Don't allow bulk updating super admins; scope by tenant for non-super_admin
  const users = await User.find(baseFilter);

  if (users.length === 0) {
    throw new ValidationError('No valid users found for update');
  }

  // Perform bulk update — tenant-scoped for non-super_admin
  const updateFilter = {
    _id: { $in: users.map(u => u._id) },
  };
  if (tenantScope) {
    updateFilter.tenant = tenantScope;
  }

  const result = await User.updateMany(
    updateFilter,
    {
      ...updateData,
      updatedBy: requestingUserId,
    }
  );

  return {
    message: 'Users updated successfully',
    updated: result.modifiedCount,
    total: userIds.length,
    skipped: userIds.length - users.length,
  };
};

/**
 * Search users
 */
const searchUsers = async (searchTerm, options = {}) => {
  const { limit = 10, role, status, tenant } = options;

  const searchRegex = new RegExp(escapeRegex(searchTerm), 'i');
  
  const query = {
    $or: [
      { email: searchRegex },
      { firstName: searchRegex },
      { lastName: searchRegex },
      { displayName: searchRegex },
      { phoneNumber: searchRegex },
    ],
  };

  if (role) {
    query.role = role;
  }

  if (status) {
    query.status = status;
  }

  if (tenant) {
    query.tenant = tenant;
  }

  const users = await User.find(query)
    .select('_id email firstName lastName displayName avatar role status')
    .limit(parseInt(limit))
    .lean();

  return users;
};

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Generate JWT auth token
 */
function generateAuthToken(user, sessionId) {
  const payload = {
    userId: user._id,
    email: user.email,
    role: user.role,
    tenant: user.tenant,
    jti: crypto.randomUUID(), // unique token id for revocation tracking
    // Revocation generation: protect rejects the token once User.tokenVersion moves on.
    tv: Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0,
  };
  // Sign-in this token belongs to (RefreshToken.sessionId).
  if (sessionId) payload.sid = String(sessionId);

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/**
 * Generate refresh token — returns { token, jti, expiresAt }
 * The caller is responsible for storing the refresh token via RefreshToken.store()
 */
function generateRefreshToken(user) {
  const jti = crypto.randomUUID();
  const payload = {
    userId: user._id,
    type: 'refresh',
    jti,
  };

  const token = jwt.sign(
    payload,
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    }
  );

  // Decode to get the exact expiry (jwt.sign doesn't return it)
  const decoded = jwt.decode(token);
  const expiresAt = new Date(decoded.exp * 1000);

  return { token, jti, expiresAt };
}

/**
 * Hash a refresh token for storage (SHA-256 — never store the raw JWT)
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Sanitize user object (remove sensitive fields)
 */
function sanitizeUser(user) {
  const sanitized = { ...user };
  
  delete sanitized.platformContactNotes;
  delete sanitized.marketplacePaymentLink;
  delete sanitized.shopInterestSync;
  delete sanitized.passwordHash;
  delete sanitized.emailVerificationToken;
  delete sanitized.emailVerificationExpires;
  delete sanitized.passwordResetToken;
  delete sanitized.passwordResetExpires;
  delete sanitized.__v;
  
  return sanitized;
}

/**
 * Enrich user data with computed fields
 */
function enrichUserData(user) {
  const now = new Date();
  
  return {
    ...user,
    
    // Account age
    accountAge: user.createdAt 
      ? Math.floor((now - new Date(user.createdAt)) / (1000 * 60 * 60 * 24))
      : 0,
    
    // Last login info
    lastLoginDaysAgo: user.lastLogin
      ? Math.floor((now - new Date(user.lastLogin)) / (1000 * 60 * 60 * 24))
      : null,
    
    // Account status indicators
    isLocked: user.accountLockedUntil && new Date(user.accountLockedUntil) > now,
    isSuspended: user.status === 'suspended',
    isActive: user.status === 'active',
    
    // Verification status
    verificationStatus: {
      email: user.isEmailVerified,
      age: user.isAgeVerified,
      emailVerifiedAt: user.emailVerifiedAt,
      ageVerifiedAt: user.ageVerifiedAt,
    },
  };
}

/**
 * Get user statistics
 */
async function getUserStatistics(baseQuery = {}) {
  const stats = await User.aggregate([
    { $match: baseQuery },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
        suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
        inactive: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } },
        deleted: { $sum: { $cond: [{ $eq: ['$status', 'deleted'] }, 1, 0] } },
        emailVerified: { $sum: { $cond: ['$isEmailVerified', 1, 0] } },
        ageVerified: { $sum: { $cond: ['$isAgeVerified', 1, 0] } },
        customers: { $sum: { $cond: [{ $eq: ['$role', 'customer'] }, 1, 0] } },
        tenantAdmins: { $sum: { $cond: [{ $eq: ['$role', 'tenant_admin'] }, 1, 0] } },
        admins: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } },
        superAdmins: { $sum: { $cond: [{ $eq: ['$role', 'super_admin'] }, 1, 0] } },
      },
    },
  ]);

  return stats[0] || {
    total: 0,
    active: 0,
    suspended: 0,
    inactive: 0,
    deleted: 0,
    emailVerified: 0,
    ageVerified: 0,
    customers: 0,
    tenantAdmins: 0,
    admins: 0,
    superAdmins: 0,
  };
};

/**
 * Get recently viewed products for a user
 */
const getRecentlyViewed = async (userId, limit = 10) => {
  const user = await User.findById(userId)
    .select('recentlyViewedProducts')
    .populate({
      path: 'recentlyViewedProducts.product',
      select: 'name type images priceRange discount brand abv',
    })
    .lean();

  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Sort by viewedAt descending and limit
  const products = (user.recentlyViewedProducts || [])
    .filter(item => item.product) // Filter out any null products
    .sort((a, b) => new Date(b.viewedAt) - new Date(a.viewedAt))
    .slice(0, limit)
    .map(item => ({
      ...item.product,
      viewedAt: item.viewedAt,
    }));

  return { products };
};

/**
 * Add product to recently viewed
 */
const addRecentlyViewed = async (userId, productId) => {
  // Validate productId
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new ValidationError('Invalid product ID');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Remove if already exists (to avoid duplicates)
  user.recentlyViewedProducts = user.recentlyViewedProducts.filter(
    item => item.product.toString() !== productId
  );

  // Add to beginning
  user.recentlyViewedProducts.unshift({
    product: productId,
    viewedAt: new Date(),
  });

  // Keep only last 20 products
  if (user.recentlyViewedProducts.length > 20) {
    user.recentlyViewedProducts = user.recentlyViewedProducts.slice(0, 20);
  }

  await user.save();

  return { success: true };
};

/**
 * Clear recently viewed products
 */
const clearRecentlyViewed = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  user.recentlyViewedProducts = [];
  await user.save();

  return { success: true };
};

module.exports = {
  registerUser,
  createUserAsAdmin,
  loginUser,
  completeMfaLogin,
  refreshAuthToken,
  getAllUsers,
  getUserById,
  getUserByEmail,
  findUserByEmail,
  updateUser,
  deleteUser,
  permanentlyDeleteUser,
  changePassword,
  assertPasswordStrength,
  verifyOwnPassword,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  resendEmailVerification,
  verifyAge,
  updateUserPreferences,
  getUserProfile,
  updateUserAvatar,
  suspendUser,
  activateUser,
  getUsersByTenant,
  getUserActivityLog,
  bulkUpdateUsers,
  searchUsers,
  getUserStatistics,
  getRecentlyViewed,
  addRecentlyViewed,
  clearRecentlyViewed,
};
