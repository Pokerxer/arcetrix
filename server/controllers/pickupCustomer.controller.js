'use strict';
// Customer pickup endpoints (/api/pickup) — contract §3.2/§3.4. Thin.
const asyncHandler = require('../utils/asyncHandler');
const R = require('../services/pickup/reservations');
const { ok } = require('../routes/pickupRouteKit');

exports.eligibility = asyncHandler(async (req, res) => ok(res, await R.eligibility(req.body)));
exports.create = asyncHandler(async (req, res) => ok(res, await R.createReservation(req), 201));
exports.mine = asyncHandler(async (req, res) => ok(res, await R.listMine(req)));
exports.get = asyncHandler(async (req, res) => ok(res, await R.getMine(req, req.params.id)));
exports.code = asyncHandler(async (req, res) => ok(res, await R.issueCode(req, req.params.id)));
exports.cancel = asyncHandler(async (req, res) => ok(res, await R.cancelMine(req, req.params.id)));
exports.accept = asyncHandler(async (req, res) => ok(res, await R.acceptRevision(req, req.params.id, req.params.revision)));
exports.reject = asyncHandler(async (req, res) => ok(res, await R.rejectRevision(req, req.params.id, req.params.revision)));
