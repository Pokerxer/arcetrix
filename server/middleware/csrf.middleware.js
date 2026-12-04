// middleware/csrf.middleware.js
//
// CSRF protection using the double-submit cookie pattern.
//
// When the user authenticates, the backend sets a `dh_csrf` cookie
// (NOT httpOnly — frontend JS must read it). The frontend reads this cookie
// and sends its value as the `x-csrf-token` header on every state-changing
// request (POST/PUT/PATCH/DELETE).
//
// This middleware compares the header against the cookie. If they match,
// the request is legitimate (same-origin). A cross-site attacker cannot
// read the cookie (SameSite=Strict + different origin) so cannot forge
// the header.
//
// Exemptions:
// - GET/HEAD/OPTIONS are safe (no CSRF check)
// - Requests with an Authorization: Bearer header are Bearer-token-authenticated
//   (POS, mobile, API clients) — they are inherently immune to CSRF because
//   the attacker cannot read the token from another origin
// - Explicit public auth and analytics paths have their own request controls.

const { UnauthorizedError } = require('../utils/errors');
const { COOKIE_NAMES } = require('../utils/cookies');

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

// These public endpoints are also called using sendBeacon.
const PUBLIC_ANALYTICS_PATHS = new Set([
  '/api/analytics/track',
  '/api/analytics/track/duration',
  '/api/analytics/track/conversion',
]);

// Auth endpoints that must work even when a stale auth cookie is present.
// A user with an expired session needs to be able to log in/out/register
// regardless of whether their old cookies are still in the browser.
const AUTH_PATHS = new Set([
  '/api/users/login',
  '/api/users/register',
  '/api/users/logout',
  '/api/users/forgot-password',
  '/api/users/refresh-token',
  '/api/users/verify-age',
  '/api/pos/auth/pin-login',
  '/api/pos/auth/staff-login',
]);

function isBearerAuth(req) {
  const auth = req.headers.authorization;
  return !!auth && auth.startsWith('Bearer ') && auth.split(' ')[1]?.length > 0;
}

const csrfProtection = (req, res, next) => {
  // Safe methods don't need CSRF checks
  if (SAFE_METHODS.includes(req.method)) {
    return next();
  }

  // Bearer-token-authenticated requests are immune to CSRF
  if (isBearerAuth(req)) {
    return next();
  }

  const path = req.originalUrl.split('?')[0].toLowerCase().replace(/\/$/, '');
  if (PUBLIC_ANALYTICS_PATHS.has(path) || AUTH_PATHS.has(path)) {
    return next();
  }

  // If there's no auth cookie, this is a public request (login, register,
  // forgot-password, reset-password, verify-email) — no session to forge.
  // Only enforce CSRF when the user IS cookie-authenticated.
  const hasAuthCookie = !!req.cookies?.[COOKIE_NAMES.access];
  if (!hasAuthCookie) {
    return next();
  }

  // Cookie-authenticated request → require CSRF double-submit
  const cookieToken = req.cookies?.[COOKIE_NAMES.csrf];
  const headerToken = req.headers['x-csrf-token'];

  // Both must be present and match
  if (!cookieToken || !headerToken) {
    throw new UnauthorizedError('CSRF token missing — please refresh the page and try again.');
  }

  if (cookieToken !== headerToken) {
    throw new UnauthorizedError('CSRF token mismatch — request rejected.');
  }

  next();
};

module.exports = { csrfProtection };