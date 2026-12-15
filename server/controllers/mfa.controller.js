// controllers/mfa.controller.js
//
// Thin pass-through to mfa.service for the MFA HTTP endpoints.

const asyncHandler = require('../utils/asyncHandler');
const { getClientContext } = require('../utils/clientContext');
const { successResponse } = require('../utils/response');
const mfaService = require('../services/mfa.service');
const { setAuthCookies, setCsrfCookie, setMfaCookie, generateCsrfToken } = require('../utils/cookies');
const security = require('../services/accountSecurity.service');

// Mirrors the 10-minute expiry in mfaService.generateMfaVerifiedToken, so the
// client can re-prove before a privileged call is refused rather than after.
const MFA_TOKEN_TTL_SECONDS = 10 * 60;

/**
 * @desc    Start MFA setup — generate TOTP secret + QR otpauth URL
 * @route   POST /api/users/mfa/enable
 * @access  Private
 */
exports.enableMfa = asyncHandler(async (req, res) => {
  // Re-prove the password: a stolen session must not be able to bind its own
  // authenticator to the account. Wrong guesses count toward lockout.
  await require('../services/user.service').verifyOwnPassword(req.user._id, req.body?.currentPassword);
  const result = await mfaService.enableMfa(req.user._id);
  successResponse(res, result, 'MFA setup initiated');
});

/**
 * @desc    Verify MFA setup — confirm the user can generate codes, enable MFA
 * @route   POST /api/users/mfa/verify-setup
 * @access  Private
 */
exports.verifyMfaSetup = asyncHandler(async (req, res) => {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({ success: false, message: 'Please provide the verification code' });
  }
  const result = await mfaService.verifyMfaSetup(req.user._id, code);
  // MFA changed: retire every access token issued before it. Devices that
  // still hold a refresh token (this one included) refresh once and carry on.
  await security.bumpTokenVersion(req.user._id);
  await security.recordSecurityEvent(req.user, security.SECURITY_ACTIONS.MFA_ENABLED, { req });
  successResponse(res, { ...result, reauthenticate: false, tokensRotated: true }, 'MFA enabled');
});

/**
 * @desc    Disable MFA — requires current TOTP or backup code
 * @route   POST /api/users/mfa/disable
 * @access  Private
 */
exports.disableMfa = asyncHandler(async (req, res) => {
  const { code, currentPassword } = req.body || {};
  if (!code) {
    return res.status(400).json({ success: false, message: 'Please provide the verification code' });
  }
  mfaService.assertCode(code);
  await require('../services/user.service').verifyOwnPassword(req.user._id, currentPassword);
  const result = await mfaService.disableMfa(req.user._id, code);
  await security.bumpTokenVersion(req.user._id);
  await security.recordSecurityEvent(req.user, security.SECURITY_ACTIONS.MFA_DISABLED, { req });
  successResponse(res, { ...result, tokensRotated: true }, 'MFA disabled');
});

/**
 * @desc    Verify MFA challenge at login — accept TOTP/backup code, issue mfa-verified token
 * @route   POST /api/users/mfa/verify
 * @access  Public (uses pending-mfa token in body to identify the user)
 */
/**
 * @desc    Regenerate MFA backup codes (old ones stop working; shown once)
 * @route   POST /api/users/mfa/backup-codes
 * @access  Private — needs { currentPassword }, same lockout as mfa/enable
 */
exports.regenerateBackupCodes = asyncHandler(async (req, res) => {
  if (!req.user.mfaEnabled) {
    return res.status(400).json({ success: false, message: 'Turn on two-factor sign-in before generating backup codes' });
  }
  await require('../services/user.service').verifyOwnPassword(req.user._id, req.body?.currentPassword);
  const result = await security.regenerateBackupCodes(req.user, req);
  res.set('Cache-Control', 'private, no-store');
  successResponse(res, result, 'Backup codes regenerated');
});

exports.verifyLoginMfa = asyncHandler(async (req, res) => {
  const { pendingMfaToken, code } = req.body;
  if (!pendingMfaToken || !code) {
    return res.status(400).json({
      success: false,
      message: 'Please provide the pending MFA token and verification code',
    });
  }

  // Verify the pending-mfa token (issued by loginUser when MFA is required)
  const jwt = require('jsonwebtoken');
  let userId;
  try {
    const decoded = jwt.verify(pendingMfaToken, process.env.JWT_SECRET);
    if (decoded.type !== 'pending_mfa' || !decoded.userId) {
      return res.status(401).json({ success: false, message: 'Invalid or expired MFA session' });
    }
    userId = decoded.userId;
  } catch {
    return res.status(401).json({ success: false, message: 'MFA session expired. Please log in again.' });
  }

  // Verify the TOTP/backup code (a wrong code is recorded for the account's
  // security activity, then rethrown unchanged)
  let result;
  try {
    result = await mfaService.verifyLoginMfa(userId, code);
  } catch (error) {
    if (error?.statusCode === 400) {
      const User = require('../models/User');
      const owner = await User.findById(userId).select('_id role email').lean().catch(() => null);
      const { ipAddress, userAgent } = getClientContext(req);
      await security.recordSecurityEvent(owner, security.SECURITY_ACTIONS.MFA_CHALLENGE_FAILED, { ipAddress, userAgent, result: 'failure' });
    }
    throw error;
  }

  // Issue a full access + refresh token (the user is now fully authenticated)
  const userService = require('../services/user.service');
  // Browser UA/IP when forwarded by the trusted admin server (display only)
  const authResult = await userService.completeMfaLogin(userId, getClientContext(req));

  // Set auth cookies for the now-fully-authenticated session
  if (authResult.token) {
    setAuthCookies(res, authResult.token, authResult.refreshToken || '');
    const csrfToken = generateCsrfToken();
    setCsrfCookie(res, csrfToken);
  }

  // Proof of a recent MFA challenge, for `requireMfa` on privileged routes.
  // Returned in the body as well as the cookie: the admin dashboard logs in
  // server-side through NextAuth, so it never receives this API's cookies.
  const mfaToken = mfaService.generateMfaVerifiedToken(userId);
  setMfaCookie(res, mfaToken);

  successResponse(
    res,
    { ...authResult, mfaToken, mfaTokenExpiresIn: MFA_TOKEN_TTL_SECONDS },
    'MFA verification successful'
  );
});

/**
 * @desc    Re-prove MFA mid-session — issues a fresh mfa-verified token
 * @route   POST /api/users/mfa/step-up
 * @access  Private (protect, but deliberately NOT behind requireMfa)
 *
 * The mfa-verified token deliberately lives only 10 minutes: it attests to a
 * recent challenge rather than flagging the session. Without this endpoint a
 * privileged action attempted after that window is refused with no way to
 * satisfy it short of signing out and back in.
 */
exports.stepUpMfa = asyncHandler(async (req, res) => {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({
      success: false,
      message: 'Please provide the verification code',
    });
  }

  // Issuing a token to an account with no MFA would manufacture exactly the
  // proof requireMfa exists to demand.
  if (!req.user.mfaEnabled) {
    return res.status(400).json({
      success: false,
      message: 'MFA is not enabled for this account',
    });
  }

  // Always the authenticated user — never an id from the request body.
  const userId = String(req.user._id);
  const result = await mfaService.verifyLoginMfa(userId, code);

  const mfaToken = mfaService.generateMfaVerifiedToken(userId);
  setMfaCookie(res, mfaToken);

  successResponse(
    res,
    { mfaToken, mfaTokenExpiresIn: MFA_TOKEN_TTL_SECONDS, method: result.method },
    'MFA verification successful'
  );
});