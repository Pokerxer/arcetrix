const express = require('express');
const router  = express.Router();
const { getGoogleMerchantFeed } = require('../controllers/merchantFeed.controller');

// Public — Google Merchant Center fetches this on a schedule, unauthenticated.
router.get('/google-merchant.xml', getGoogleMerchantFeed);

module.exports = router;
