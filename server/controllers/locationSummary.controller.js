const asyncHandler = require('../utils/asyncHandler');
const { locationSummary } = require('../services/locationSummary.service');

// GET /api/warehouses/locations-summary — tenant from requireOwnTenant only.
module.exports = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, data: await locationSummary(req.tenant._id) });
});
