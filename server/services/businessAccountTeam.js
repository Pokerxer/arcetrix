'use strict';

const { createHash, randomBytes } = require('node:crypto');
const { isValidObjectId } = require('mongoose');
const Account = require('../models/BusinessAccount');
const User = require('../models/User');
const { sendEmail } = require('./email.service');
const { memberFilter, updateAccount } = require('./businessAccountDirectory');
const { ROLES, accountView, emailAddress, memberOf } = require('./businessAccountPolicy');
const { ConflictError, ForbiddenError, NotFoundError, ValidationError } = require('../utils/errors');
const { platformIdentity } = require('../utils/customerIdentity');

const MAX_TEAM = 100;
const MAX_INVITATIONS = 40;
const hash = token => createHash('sha256').update(token).digest('hex');

function assignableRole(role, actorRole) {
  if (!ROLES.includes(role) || role === 'owner') throw new ValidationError('Choose a valid team role');
  if (role === 'admin' && actorRole !== 'owner') throw new ForbiddenError('Only the business owner can assign administrators');
  return role;
}

async function listTeam(req) {
  const { members, invitations } = req.businessOrganization;
  const users = await User.find({ _id: { $in: members.map(member => member.user) } })
    .select('firstName lastName email').lean();
  const usersById = new Map(users.map(user => [String(user._id), user]));
  return {
    members: members.map(member => ({ ...member, profile: usersById.get(String(member.user)) })),
    invitations: invitations.filter(invite => invite.expiresAt > new Date()).map(({ _id, email, role, expiresAt }) => ({ _id, email, role, expiresAt })),
  };
}

async function invite(req) {
  const email = emailAddress(req.body.email);
  const role = assignableRole(req.body.role, req.businessRole);
  const now = new Date();
  const membership = { ...memberFilter(req), status: 'approved' };
  const existingUser = await User.findOne({ email, ...platformIdentity() }).select('_id').lean();
  if (existingUser && memberOf(req.businessOrganization, existingUser._id)) {
    throw new ConflictError('This person already belongs to the business account');
  }
  await Account.updateOne({ ...membership, 'invitations.expiresAt': { $lte: now } }, {
    $pull: { invitations: { expiresAt: { $lte: now } } },
    $inc: { __v: 1 },
  });
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(now.getTime() + 7 * 86400000);
  const account = await updateAccount({
    ...membership,
    'invitations.email': { $ne: email },
    [`invitations.${MAX_INVITATIONS - 1}`]: { $exists: false },
    ...(existingUser ? { 'members.user': { $ne: existingUser._id } } : {}),
  }, {
    $push: { invitations: { role, email, invitedBy: req.user._id, tokenHash: hash(token), expiresAt } },
  });
  const invitation = account.invitations.find(invitation => invitation.email === email);
  const url = new URL('/business/dashboard', process.env.PLATFORM_URL || 'https://drinksharbour.com');
  url.searchParams.set('organization', String(account._id));
  url.searchParams.set('invitation', token);
  const result = await sendEmail({
    to: email,
    subject: 'DrinksHarbour Business team invitation',
    text: `You were invited to join a DrinksHarbour Business account. Sign in using this email address and open ${url.href} within seven days to accept.`,
  });
  return { _id: invitation._id, email, role, expiresAt, emailSent: !!result?.success };
}

async function revokeInvite(req, inviteId) {
  if (!isValidObjectId(inviteId)) throw new NotFoundError('Team invitation not found');
  const target = req.businessOrganization.invitations.find(invitation => String(invitation._id) === inviteId);
  if (!target) throw new NotFoundError('Team invitation not found');
  assignableRole(target.role, req.businessRole);
  await updateAccount({ ...memberFilter(req), 'invitations._id': inviteId }, {
    $pull: { invitations: { _id: inviteId } },
  });
}

async function accept(req, orgId) {
  const { token } = req.body;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new ValidationError('Invalid team invitation');
  const match = { email: req.user.email.toLowerCase(), tokenHash: hash(token), expiresAt: { $gt: new Date() } };
  const account = await Account.findOne({ _id: orgId, status: 'approved', invitations: { $elemMatch: match } }).lean();
  const invitation = account?.invitations.find(invite => invite.email === match.email && invite.expiresAt > new Date());
  if (!invitation) {
    const joined = await Account.findOne({ _id: orgId, 'members.user': req.user._id }).lean();
    if (joined) return accountView(joined, memberOf(joined, req.user._id).role);
    throw new NotFoundError('Team invitation expired or could not be found');
  }
  const updated = await updateAccount({
    _id: orgId, status: 'approved', 'members.user': { $ne: req.user._id },
    [`members.${MAX_TEAM - 1}`]: { $exists: false },
    invitations: { $elemMatch: { ...match, _id: invitation._id, role: invitation.role } },
  }, {
    $push: { members: { user: req.user._id, role: invitation.role } },
    $pull: { invitations: { _id: invitation._id } },
  });
  return accountView(updated, invitation.role);
}

async function changeMember(req, userId, role) {
  if (!isValidObjectId(userId)) throw new NotFoundError('Team member not found');
  const target = memberOf(req.businessOrganization, userId);
  if (!target) throw new NotFoundError('Team member not found');
  assignableRole(target.role, req.businessRole);
  const match = { user: userId, role: target.role };
  const filter = { ...memberFilter(req), $and: [{ members: { $elemMatch: match } }] };
  if (role === undefined) {
    await updateAccount(filter, { $pull: { members: match } });
    return;
  }
  assignableRole(role, req.businessRole);
  const updated = await Account.findOneAndUpdate(filter, {
    $set: { 'members.$[target].role': role },
    $inc: { __v: 1 },
  }, {
    arrayFilters: [{ 'target.user': userId, 'target.role': target.role }],
    new: true,
    runValidators: true,
  }).lean();
  if (!updated) throw new ConflictError('The business team changed. Reload and try again.');
  return updated;
}

module.exports = { listTeam, invite, revokeInvite, accept, changeMember };
