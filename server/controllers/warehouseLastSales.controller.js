const asyncHandler = require('../utils/asyncHandler');
const { getTenantId } = require('../utils/tenantContext');
const { getWarehouseLastSales } = require('../services/warehouseLastPrices');

// GET /api/warehouses/:id/last-sales
// The newest sale price of EVERY line at this warehouse, in one request
// (grid cards' "Sells"); keyed 'subProductId|sizeId'.
module.exports = asyncHandler(async (req, res) => {
  const data = await getWarehouseLastSales(getTenantId(req), req.params.id);
  res.json({ success: true, data });
});
