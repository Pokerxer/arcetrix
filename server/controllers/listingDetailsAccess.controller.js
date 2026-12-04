const asyncHandler = require('../utils/asyncHandler');
const { getTenantId } = require('../utils/tenantContext');
const { logPrivilegedAction } = require('../utils/auditLog');
const { getListingDetails, updateListingDetails } = require('../services/listingDetailsAccess');

exports.list = asyncHandler(async (req, res) => {
  const data = await getListingDetails(req.user, getTenantId(req), req.query);
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, data });
});

exports.update = asyncHandler(async (req, res) => {
  const tenant = getTenantId(req);
  const fields = await updateListingDetails(req.user, tenant, req.params.id, req.body);
  await logPrivilegedAction(req, 'SUBPRODUCT_DETAILS_UPDATE', 'update', {
    targetType: 'SubProduct', targetId: req.params.id, targetTenantId: tenant,
    changes: { after: { fields } },
  });
  res.json({ success: true });
});
