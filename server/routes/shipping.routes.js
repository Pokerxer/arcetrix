// routes/shipping.routes.js
const express = require('express');
const rateLimit = require('express-rate-limit');
const { getShippingRate, getLGAs, getStates, getZones, getFirstOrderPerk } = require('../controllers/shipping.controller');
const { estimateValidations, estimateDeliveryOptions } = require('../controllers/deliveryEstimate.controller');
const { validate } = require('../middleware/validation.middleware');
const { optionalProtect } = require('../middleware/auth.middleware');
const router = express.Router();

// Per-endpoint limiter for the public estimate (same posture as the login /
// register limiters): generous for a browsing shopper, tight against scraping.
// express-rate-limit's in-process memory store — per instance, no Redis.
const estimateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, forwardedHeader: false },
  message: { success: false, message: 'Too many delivery estimates requested. Please try again shortly.' },
});

// Quoting stays open to guests — optionalProtect only attaches req.user when a
// valid session cookie is present, which is what the first-purchase delivery
// waiver needs in order to know who is asking.
router.get('/calculate',        optionalProtect, getShippingRate);
router.get('/first-order-perk', optionalProtect, getFirstOrderPerk);
// Public pre-checkout estimate: weight/dimension-based interstate pricing with
// doorstep and park-pickup options (audit item 2). No auth — guests quote too;
// POST with no auth cookie passes the double-submit CSRF check by design.
router.post('/estimate', estimateLimiter, validate(estimateValidations), optionalProtect, estimateDeliveryOptions);
router.get('/lgas',      getLGAs);
router.get('/states',    getStates);
router.get('/zones',     getZones);

module.exports = router;
