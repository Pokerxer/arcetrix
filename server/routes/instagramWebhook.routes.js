'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { verify, receive } = require('../controllers/instagramWebhook.controller');

const router = express.Router();

// Meta's own traffic is a few requests per DM; this only stops a flood of
// unsigned junk from reaching the HMAC check.
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, forwardedHeader: false },
});

router.get('/', webhookLimiter, verify);
router.post('/', webhookLimiter, receive);

module.exports = router;
