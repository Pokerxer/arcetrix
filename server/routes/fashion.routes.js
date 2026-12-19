'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { catalogue } = require('../services/fashionMarketplace');
router.get(
  '/catalogue',
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.json({ success: true, data: await catalogue() });
  }),
);
module.exports = router;
