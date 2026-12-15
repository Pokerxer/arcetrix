'use strict';
// /api/pickup — customer pickup. Eligibility is public (rate-limited); every
// other route needs a signed-in customer and touches only their own records.
// 404 everywhere unless PICKUP_FEATURE_ENABLED === 'true' (D2).
const express = require('express');
const rateLimit = require('express-rate-limit');
const { protect } = require('../middleware/auth.middleware');
const c = require('../controllers/pickupCustomer.controller');
const { pickupFeatureFlag, pickupErrorHandler, notFound } = require('./pickupRouteKit');
const { limiterStore } = require('../services/pickup/throttle');

// M3: counts live in a shared store (Redis when configured, else Mongo) —
// never per-instance memory.
const limited = (scope, max, keyByUser = false) => rateLimit({
  ...limiterStore(`pickup:${scope}`),
  windowMs: 60 * 1000, max, standardHeaders: true, legacyHeaders: false,
  ...(keyByUser ? { keyGenerator: (req) => `pickup-user:${req.user?._id}` } : {}),
  handler: (req, res) => res.status(429).json({ success: false, code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' }),
  validate: { xForwardedForHeader: false, forwardedHeader: false, keyGeneratorIpFallback: false },
});

function customerOnly(req, res, next) {
  if (req.user?.role === 'customer') return next();
  return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Sign in with a customer account to reserve for pickup.' });
}
customerOnly.authorizedRoles = ['customer'];

function cronSecretMatches(header, secret) {
  if (typeof secret !== 'string' || secret.length < 32) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(typeof header === 'string' ? header : '');
  return got.length === expected.length && require('crypto').timingSafeEqual(got, expected);
}

async function pickupExpiryTrigger(req, res, next) {
  if (!cronSecretMatches(req.headers.authorization, process.env.CRON_SECRET)) return notFound(req, res);
  try {
    const result = await require('../jobs/pickupExpiry.job').tickPickupExpiry();
    return res.json({ success: true, data: result || {} });
  } catch (err) { return next(err); }
}

const router = express.Router();
router.use(pickupFeatureFlag);
router.post('/eligibility', limited('eligibility', 30), c.eligibility);
// Expiry sweep trigger for serverless hosts where node-cron never fires
// (security review H2). Vercel Cron sends GET with `Authorization: Bearer
// $CRON_SECRET`. No secret configured (or shorter than 32 chars) → 404.
router.get('/internal/expiry', pickupExpiryTrigger);
router.use(protect, customerOnly);
router.post('/reservations', limited('reserve', 10, true), c.create);
router.get('/reservations/mine', c.mine);
router.get('/reservations/:id', c.get);
router.post('/reservations/:id/code', limited('code', 10, true), c.code);
router.post('/reservations/:id/cancel', c.cancel);
router.post('/reservations/:id/revisions/:revision/accept', c.accept);
router.post('/reservations/:id/revisions/:revision/reject', c.reject);
router.use(notFound);
router.use(pickupErrorHandler('pickup-customer'));

module.exports = router;
