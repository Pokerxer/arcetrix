'use strict';
// /api/pos/pickup — POS pickup. POS token only (admin/platform JWTs refused),
// branch = the cashier's open session shop (a different ?shopId= is refused),
// explicit location grant or tenant_owner/tenant_admin. No mark-paid route.
// Mounted BEFORE /api/pos so pos.routes' router-level guards never see it.
const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { limiterStore } = require('../services/pickup/throttle');
const { protectPOS } = require('../middleware/pos.middleware');
const c = require('../controllers/pickupPos.controller');
const { pickupFeatureFlag, pickupErrorHandler, notFound } = require('./pickupRouteKit');

function posTokenOnly(req, res, next) {
  const header = req.headers.authorization || '';
  let decoded = null;
  try { decoded = header.startsWith('Bearer ') ? jwt.verify(header.slice(7), process.env.JWT_SECRET) : null; } catch { decoded = null; }
  if (!decoded || decoded.type !== 'pos') {
    return res.status(401).json({ success: false, code: 'POS_TOKEN_REQUIRED', message: 'Sign in to the POS to handle pickup orders.' });
  }
  return next();
}
posTokenOnly.authorizedRoles = ['tenant_owner', 'tenant_admin', 'tenant_staff'];

// M3: per POS session (after the branch is resolved) — 120 requests a minute.
const perSession = rateLimit({
  ...limiterStore('pickup:pos-session'),
  windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `pickup-pos:${req.pickupSession?._id || req.user?._id}`,
  handler: (req, res) => res.status(429).json({ success: false, code: 'RATE_LIMITED', message: 'Too many requests from this till. Please wait a moment.' }),
  validate: { xForwardedForHeader: false, forwardedHeader: false, keyGeneratorIpFallback: false },
});

const router = express.Router();
router.use(pickupFeatureFlag);
router.use(posTokenOnly, protectPOS, c.resolveBranch, perSession);
router.get('/orders', c.list);
router.get('/orders/:id', c.get);
router.post('/orders/:id/confirm', c.confirm);
router.post('/orders/:id/decline', c.decline);
router.post('/lookup', c.lookup);
router.post('/orders/:id/revisions', c.revise);
router.post('/orders/:id/payment-link', c.paymentLink);
router.get('/orders/:id/payment-status', c.paymentStatus);
router.post('/orders/:id/handover', c.handover);
router.post('/orders/:id/collect', c.collect);
router.post('/orders/:id/cancel', c.cancel);
router.use(notFound);
router.use(pickupErrorHandler('pickup-pos'));

module.exports = router;
