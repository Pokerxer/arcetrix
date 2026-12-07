const asyncHandler = require('../utils/asyncHandler');
const { getTenantId } = require('../utils/tenantContext');
const { getWarehouseLinePricing } = require('../services/warehouseLinePricing');

// GET /api/warehouses/:id/line-pricing?subProduct=&size=
// This warehouse's cost (open lots + cost history) and actual selling price.
module.exports = asyncHandler(async (req, res) => {
  const { subProduct, size } = req.query;
  const data = await getWarehouseLinePricing(getTenantId(req), req.params.id, { subProduct, size });
  res.json({ success: true, data });
});
