'use strict';

const { isObjectIdOrHexString } = require('mongoose');
const Account = require('../models/BusinessAccount');
const { memberOf } = require('../services/businessAccountPolicy');
const handler = require('../utils/asyncHandler');
const { ForbiddenError, NotFoundError } = require('../utils/errors');

function businessOrgId(req) {
  const id = req.params.orgId;
  if (!isObjectIdOrHexString(id)) throw new NotFoundError('Business account not found');
  return id;
}

function requireBusinessMember(roles, { approved = false } = {}) {
  return handler(async (req, res, next) => {
    const id = businessOrgId(req);
    const organization = await Account.findOne({ _id: id, 'members.user': req.user._id }).lean();
    const member = organization && memberOf(organization, req.user._id);
    if (!member) throw new NotFoundError('Business account not found');
    if (roles && !roles.includes(member.role)) throw new ForbiddenError('Your business role does not allow this action');
    if (approved && organization.status !== 'approved') throw new ForbiddenError('Business account approval is required');
    req.businessOrganization = organization;
    req.businessRole = member.role;
    next();
  });
}

function requireBusinessAdmin(req, res, next) {
  if (!req.user || req.user.tenant || !['admin', 'super_admin'].includes(req.user.role)) {
    throw new ForbiddenError('Platform business administration access is required');
  }
  next();
}
requireBusinessAdmin.authorizedRoles = ['admin', 'super_admin'];

module.exports = { businessOrgId, requireBusinessMember, requireBusinessAdmin };
