const asyncHandler = require('../utils/asyncHandler');
const { logPrivilegedAction } = require('../utils/auditLog');
const access = require('../services/warehouseAccess');

exports.list = asyncHandler(async (req, res) => {
  const tenant = access.warehouseAccessOwner(req);
  res.json({ success: true, data: await access.listWarehouseAccess(tenant) });
});

exports.replace = asyncHandler(async (req, res) => {
  const tenant = access.warehouseAccessOwner(req);
  const grant = await access.replaceWarehouseGrant(tenant, req.body);
  await logPrivilegedAction(req, 'WAREHOUSE_ACCESS_GRANT', 'update', {
    targetType: 'Warehouse', targetId: grant.warehouse, targetTenantId: tenant,
    changes: { after: {
      subjectType: grant.subjectType, subject: grant.subject, actions: grant.actions, members: grant.members, registers: grant.registers,
    } },
  });
  res.json({ success: true });
});

exports.revoke = asyncHandler(async (req, res) => {
  const tenant = access.warehouseAccessOwner(req);
  const grant = await access.revokeWarehouseGrant(tenant, req.body);
  if (grant) {
    await logPrivilegedAction(req, 'WAREHOUSE_ACCESS_REVOKE', 'update', {
      targetType: 'Warehouse', targetId: grant.warehouse, targetTenantId: tenant,
      changes: { before: {
        subjectType: grant.subjectType, subject: grant.subject, actions: grant.actions, members: grant.members, registers: grant.registers,
      } },
    });
  }
  res.json({ success: true });
});
