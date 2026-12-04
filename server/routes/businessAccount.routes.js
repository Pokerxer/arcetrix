'use strict';

const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { protect } = require('../middleware/auth.middleware');
const { businessOrgId, requireBusinessMember, requireBusinessAdmin } = require('../middleware/businessAccount.middleware');
const Account = require('../models/BusinessAccount');
const User = require('../models/User');
const directory = require('../services/businessAccountDirectory');
const team = require('../services/businessAccountTeam');
const documents = require('../services/businessAccountDocuments');
const tiers = require('../services/businessAccountTier');
const purchases = require('../services/businessAccountPurchases');
const { MANAGERS, accountView, memberOf } = require('../services/businessAccountPolicy');
const handler = require('../utils/asyncHandler');
const { NotFoundError, ValidationError } = require('../utils/errors');

const router = Router();
const manager = requireBusinessMember(MANAGERS);
const approvedManager = requireBusinessMember(MANAGERS, { approved: true });
const organization = '/organizations/:orgId';
const adminOrganization = '/admin/organizations/:orgId';

function privateResponse(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  next();
}

const customer = [protect, privateResponse];
const admin = [...customer, requireBusinessAdmin];
const limiter = max => rateLimit({
  windowMs: 60 * 60 * 1000,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => String(req.user._id),
  message: { success: false, message: 'Too many attempts. Please try again later.' },
});
const respond = (res, data, status = 200) => res.status(status).json({ success: true, data });

router.get('/membership-tiers', handler(async (req, res) => respond(res, await tiers.listTiers())));
router.get('/organizations', ...customer, handler(async (req, res) => {
  const accounts = await Account.find({ 'members.user': req.user._id })
    .select('-invitations -documents -history').sort({ updatedAt: -1, _id: -1 }).lean();
  respond(res, accounts.map(org => accountView(org, memberOf(org, req.user._id).role)));
}));
router.post('/organizations', ...customer, limiter(20), handler(async (req, res) => {
  respond(res, accountView(await directory.createAccount(req.user, req.body), 'owner'), 201);
}));
router.get(organization, ...customer, requireBusinessMember(), handler(async (req, res) => {
  const account = req.businessOrganization;
  const [totals, manager] = await Promise.all([
    account.status === 'approved' ? purchases.verifiedPurchases(account._id) : null,
    account.accountManagerId ? User.findOne({
      _id: account.accountManagerId, role: { $in: ['admin', 'super_admin'] }, tenant: null, status: 'active',
    }).select('firstName lastName -_id').lean() : null,
  ]);
  respond(res, { ...accountView(account, req.businessRole), purchases: totals, accountManager: manager });
}));
router.patch(organization, ...customer, manager, handler(async (req, res) => {
  respond(res, accountView(await directory.saveProfile(req), req.businessRole));
}));
router.post(`${organization}/submit`, ...customer, manager, handler(async (req, res) => {
  respond(res, accountView(await directory.submitAccount(req), req.businessRole));
}));
router.get(`${organization}/team`, ...customer, manager, handler(async (req, res) => respond(res, await team.listTeam(req))));
router.post(`${organization}/team/invitations`, ...customer, approvedManager, limiter(20), handler(async (req, res) => {
  respond(res, await team.invite(req), 201);
}));
router.delete(`${organization}/team/invitations/:inviteId`, ...customer, manager, handler(async (req, res) => {
  await team.revokeInvite(req, req.params.inviteId);
  respond(res, null);
}));
router.post(`${organization}/team/invitations/accept`, ...customer, limiter(30), handler(async (req, res) => {
  respond(res, await team.accept(req, businessOrgId(req)));
}));
router.patch(`${organization}/team/:userId`, ...customer, manager, handler(async (req, res) => {
  if (!req.body.role) throw new ValidationError('Choose a team role');
  const updated = await team.changeMember(req, req.params.userId, req.body.role);
  respond(res, await team.listTeam({ businessOrganization: updated }));
}));
router.delete(`${organization}/team/:userId`, ...customer, manager, handler(async (req, res) => {
  await team.changeMember(req, req.params.userId);
  respond(res, null);
}));
router.post(`${organization}/documents`, ...customer, manager, limiter(20), documents.upload, handler(async (req, res) => {
  respond(res, accountView(await documents.addDocument(req), req.businessRole), 201);
}));
router.get(`${organization}/documents/:documentId`, ...customer, manager, handler(async (req, res) => {
  await documents.sendDocument(req, res, directory.memberFilter(req));
}));
router.delete(`${organization}/documents/:documentId`, ...customer, manager, handler(async (req, res) => {
  respond(res, accountView(await documents.removeDocument(req), req.businessRole));
}));

router.get('/admin/organizations', ...admin, handler(async (req, res) => {
  const { accounts, pagination } = await directory.listForReview(req.query);
  res.json({ success: true, data: accounts.map(org => accountView(org, undefined, true)), pagination });
}));
router.get(adminOrganization, ...admin, handler(async (req, res) => {
  const account = await Account.findById(businessOrgId(req)).lean();
  if (!account) throw new NotFoundError('Business account not found');
  respond(res, accountView(account, undefined, true));
}));
router.get(`${adminOrganization}/membership-eligibility`, ...admin, handler(async (req, res) => {
  const account = await Account.findById(businessOrgId(req)).select('tier').lean();
  if (!account) throw new NotFoundError('Business account not found');
  const targetTier = req.query.tier ?? account.tier;
  if (typeof targetTier !== 'string' || !/^[a-z][a-z0-9_]{1,39}$/.test(targetTier)) throw new ValidationError('Invalid membership tier code');
  respond(res, await purchases.membershipEligibility(account._id, targetTier));
}));
router.patch(adminOrganization, ...admin, handler(async (req, res) => {
  respond(res, accountView(await directory.reviewAccount(req, businessOrgId(req)), undefined, true));
}));
router.get(`${adminOrganization}/documents/:documentId`, ...admin, handler(async (req, res) => {
  await documents.sendDocument(req, res, { _id: businessOrgId(req) });
}));
router.get('/admin/membership-tiers', ...admin, handler(async (req, res) => respond(res, await tiers.listTiers({ admin: true }))));
router.put('/admin/membership-tiers/:code', ...admin, handler(async (req, res) => {
  respond(res, await tiers.updateTier(req.params.code, req.body, req.user));
}));

module.exports = router;
