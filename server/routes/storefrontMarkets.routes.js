// GET /api/storefront-markets — public list of markets a shopper may pick, plus live
// display exchange rates (NGN base) when a non-Nigerian market is listed.
// Flags off: Nigeria only and no rates, so no outside request is ever made.
// See services/markets/storefront.js and services/markets/fxRates.js.
const express = require('express');
const { storefrontMarkets } = require('../services/markets/storefront');
const { getFxRates } = require('../services/markets/fxRates');

const router = express.Router();

router.get('/', async (req, res) => {
  const markets = storefrontMarkets();
  const currencies = [...new Set(markets.map((m) => m.currency))];
  const fx = currencies.some((c) => c !== 'NGN') ? await getFxRates(currencies) : null;
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { markets, fx } });
});

module.exports = router;
