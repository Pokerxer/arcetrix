const asyncHandler = require('../utils/asyncHandler');
const { getTenantId } = require('../utils/tenantContext');
const { getWarehouseProfitAnalysis } = require('../services/warehouseProfitAnalysis');

module.exports = asyncHandler(async (req, res) => {
  const data = await getWarehouseProfitAnalysis(getTenantId(req), req.params.id, req.query);
  res.json({ success: true, data });
});
