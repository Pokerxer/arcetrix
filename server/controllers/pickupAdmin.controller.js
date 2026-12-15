'use strict';
// Platform-admin pickup endpoints (/api/admin/pickup). Thin: all logic lives in
// services/pickup/admin.js. Success shape { success:true, data }.
const asyncHandler = require('../utils/asyncHandler');
const svc = require('../services/pickup/admin');
const { getConfig } = require('../services/pickup/config');

const ok = (res, data) => res.json({ success: true, data });
const p = (req) => req.params;

exports.getConfig = asyncHandler(async (req, res) => ok(res, await getConfig()));
exports.updateConfig = asyncHandler(async (req, res) => ok(res, await svc.updateConfig(req)));

exports.getTenant = asyncHandler(async (req, res) => ok(res, await svc.getTenantOverview(p(req).tenantId)));
exports.setVendor = asyncHandler(async (req, res) => ok(res, await svc.setVendor(req, p(req).tenantId)));

exports.updateBranch = asyncHandler(async (req, res) => ok(res, await svc.updateBranch(req, p(req).tenantId, p(req).shopId)));
exports.verifyAddress = asyncHandler(async (req, res) => ok(res, await svc.verifyAddress(req, p(req).tenantId, p(req).shopId)));
exports.enableBranch = asyncHandler(async (req, res) => ok(res, await svc.enableBranch(req, p(req).tenantId, p(req).shopId)));
exports.disableBranch = asyncHandler(async (req, res) => ok(res, await svc.disableBranch(req, p(req).tenantId, p(req).shopId)));

exports.listVariants = asyncHandler(async (req, res) => ok(res, await svc.listVariants(p(req).tenantId, p(req).shopId, req.query)));
exports.setApproval = asyncHandler(async (req, res) => ok(res, await svc.setApproval(req, p(req).tenantId, p(req).shopId, p(req).variantKey)));
exports.setPricing = asyncHandler(async (req, res) => ok(res, await svc.setPricing(req, p(req).tenantId, p(req).shopId, p(req).variantKey)));
exports.previewPricing = asyncHandler(async (req, res) => ok(res, await svc.previewPricing(p(req).tenantId, p(req).shopId, p(req).variantKey, req.body)));
exports.setShelf = asyncHandler(async (req, res) => ok(res, await svc.setShelf(req, p(req).tenantId, p(req).shopId, p(req).variantKey)));

exports.listAudit = asyncHandler(async (req, res) => ok(res, await svc.listAudit(p(req).tenantId, req.query)));

exports.reconciliation = asyncHandler(async (req, res) => ok(res, await require('../services/pickup/reconciliation').reconciliation(req.query)));
