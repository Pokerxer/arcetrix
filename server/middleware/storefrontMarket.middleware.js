// Reads the shopper's storefront market from `x-dh-market` (sent by the platform only
// when a non-Nigerian market is chosen). Unknown or unlisted values fall back to 'NG'.
// See services/markets/storefront.js.
const { resolveStorefrontMarket } = require('../services/markets/storefront');

module.exports = function storefrontMarket(req, res, next) {
  try {
    res.vary('x-dh-market');
    req.storefrontMarket = resolveStorefrontMarket(req.get('x-dh-market'));
    if (req.storefrontMarket !== 'NG') res.set('Cache-Control', 'private, no-store');
    next();
  } catch (error) { next(error); }
};
