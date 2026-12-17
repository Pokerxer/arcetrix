'use strict';
// /api/admin/pickup — platform admin (super_admin/admin) only. Contract:
// docs/superpowers/specs/RESUME-inspect-pay-pickup.md §3.1 + §3.4.
// Feature flag (D2): unless PICKUP_FEATURE_ENABLED === 'true' every route 404s,
// checked per request BEFORE auth so a disabled feature is not discoverable.
// Never mounts tenant routers that grant platform roles a bypass.
const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const c = require('../controllers/pickupAdmin.controller');
const { auditDenied } = require('../services/pickup/audit');
const { pickupFeatureFlag, pickupErrorHandler, notFound } = require('./pickupRouteKit');

const PLATFORM_ROLES = ['super_admin', 'admin'];

function platformAdminOnly(req, res, next) {
  if (PLATFORM_ROLES.includes(req.user?.role)) return next();
  const respond = () => res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Platform admin access required' });
  if (req.method === 'GET') return respond();
  return auditDenied(req).finally(respond);
}
platformAdminOnly.authorizedRoles = PLATFORM_ROLES;

const router = express.Router();
router.use(pickupFeatureFlag);
router.use(protect, platformAdminOnly);

router.get('/config', c.getConfig);
router.put('/config', c.updateConfig);

router.get('/reconciliation', c.reconciliation);

const T = '/tenants/:tenantId';
const B = `${T}/branches/:shopId`;
const V = `${B}/variants/:variantKey`;
router.get(T, c.getTenant);
router.put(`${T}/vendor`, c.setVendor);
router.get(`${T}/audit`, c.listAudit);
router.put(B, c.updateBranch);
router.post(`${B}/verify-address`, c.verifyAddress);
router.post(`${B}/enable`, c.enableBranch);
router.post(`${B}/disable`, c.disableBranch);
router.get(`${B}/variants`, c.listVariants);
router.put(`${V}/approval`, c.setApproval);
router.put(`${V}/pricing`, c.setPricing);
router.post(`${V}/pricing/preview`, c.previewPricing);
router.put(`${V}/shelf`, c.setShelf);

router.use(notFound);
router.use(pickupErrorHandler('pickup-admin'));

module.exports = router;
module.exports.pickupFeatureFlag = pickupFeatureFlag;
module.exports.platformAdminOnly = platformAdminOnly;
