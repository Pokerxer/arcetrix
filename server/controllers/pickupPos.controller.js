'use strict';
// POS pickup endpoints (/api/pos/pickup) — contract §3.3/§3.4. Thin.
const asyncHandler = require('../utils/asyncHandler');
const P = require('../services/pickup/pos');
const { ok } = require('../routes/pickupRouteKit');

exports.resolveBranch = asyncHandler(async (req, res, next) => { await P.resolveBranch(req); next(); });
exports.list = asyncHandler(async (req, res) => ok(res, await P.listOrders(req)));
exports.get = asyncHandler(async (req, res) => ok(res, await P.getOrder(req, req.params.id)));
exports.confirm = asyncHandler(async (req, res) => ok(res, await P.confirm(req, req.params.id)));
exports.decline = asyncHandler(async (req, res) => ok(res, await P.decline(req, req.params.id)));
exports.lookup = asyncHandler(async (req, res) => ok(res, await P.lookup(req)));
exports.revise = asyncHandler(async (req, res) => ok(res, await P.proposeRevision(req, req.params.id)));
exports.paymentLink = asyncHandler(async (req, res) => ok(res, await P.paymentLink(req, req.params.id)));
exports.paymentStatus = asyncHandler(async (req, res) => ok(res, await P.paymentStatus(req, req.params.id)));
exports.handover = asyncHandler(async (req, res) => ok(res, await P.handover(req, req.params.id)));
exports.collect = asyncHandler(async (req, res) => ok(res, await P.collect(req, req.params.id)));
exports.cancel = asyncHandler(async (req, res) => ok(res, await P.cancel(req, req.params.id)));
