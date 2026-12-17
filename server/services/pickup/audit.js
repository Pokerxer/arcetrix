'use strict';
// Pickup setting changes → existing AuditLog with PICKUP_* actions (05 §5).
// AuditLog.changes only declares before/after, so the scope (shopId,
// variantKey) rides inside them: changes.after = { scope, value }.
const AuditLog = require('../../models/AuditLog');

const ACTOR_ROLES = ['super_admin', 'admin', 'tenant_admin', 'tenant_owner', 'tenant_staff', 'customer', 'system'];

async function writeAudit(req, {
  action, category = 'update', tenantId = null, targetType, targetId,
  shopId = null, variantKey = null, before = null, after = null, reason = null,
  result = 'success', errorMessage,
}, session = null) {
  const scope = { shopId, variantKey };
  // L5: with a session the audit row commits (or aborts) with the change.
  const doc = {
    actorUserId: req.user?._id,
    actorRole: ACTOR_ROLES.includes(req.user?.role) ? req.user.role : 'system',
    actorEmail: req.user?.email,
    action,
    actionCategory: category,
    targetType,
    targetId,
    targetTenantId: tenantId || undefined,
    ipAddress: req.ip,
    userAgent: req.get?.('user-agent'),
    justification: reason || undefined,
    changes: { before: { scope, value: before }, after: { scope, value: after } },
    result,
    errorMessage,
  };
  if (session) return (await AuditLog.create([doc], { session }))[0];
  return AuditLog.create(doc);
}

// Best-effort: a denied write attempt by a non-platform role (06 P01).
async function auditDenied(req) {
  try {
    await writeAudit(req, {
      action: 'PICKUP_ACCESS_DENIED',
      category: 'auth',
      tenantId: (req.originalUrl || '').match(/\/tenants\/([a-f\d]{24})(?:\/|\?|$)/i)?.[1] || null,
      after: { method: req.method, path: req.originalUrl?.split('?')[0] },
      result: 'denied',
    });
  } catch { /* never mask the 403 */ }
}

module.exports = { writeAudit, auditDenied };
