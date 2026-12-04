'use strict';

const { ValidationError } = require('../utils/errors');

const ROLES = ['owner', 'admin', 'procurement_manager', 'purchasing_officer', 'accountant', 'finance_approver', 'read_only'];
const MANAGERS = ['owner', 'admin'];
const STATUSES = ['draft', 'pending_verification', 'under_review', 'additional_information_required', 'approved', 'rejected', 'suspended', 'walk_in'];
const EDITABLE_STATUSES = ['draft', 'additional_information_required'];
const REVIEW_TRANSITIONS = Object.freeze({
  pending_verification: ['under_review', 'additional_information_required', 'approved', 'rejected'],
  under_review: ['additional_information_required', 'approved', 'rejected'],
  additional_information_required: ['under_review', 'approved', 'rejected'],
  approved: ['suspended'],
  suspended: ['approved', 'rejected'],
  rejected: ['under_review'],
});
const PROFILE_STRINGS = {
  registeredName: 160, tradingName: 160, category: 100, contactName: 140, email: 254,
  phone: 40, address: 400, state: 100, city: 100, cacNumber: 80, requirements: 2000,
};
const PROFILE_ARRAYS = { deliveryLocations: 400, beverageCategories: 100 };
const PROFILE_NUMBERS = { branchCount: 100000, monthlySpend: 1000000000000 };
const REQUIRED_PROFILE = ['registeredName', 'category', 'contactName', 'email', 'phone', 'address', 'state', 'city'];
const PROFILE_FIELDS = [...Object.keys(PROFILE_STRINGS), ...Object.keys(PROFILE_ARRAYS), ...Object.keys(PROFILE_NUMBERS)];

function cleanString(value, max, field) {
  if (typeof value !== 'string' || value.trim().length > max) {
    throw new ValidationError(`${field} must be text up to ${max} characters`);
  }
  return value.trim();
}

function emailAddress(value) {
  const email = cleanString(value, 254, 'Email').toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    throw new ValidationError('Enter a valid email address');
  }
  return email;
}

function cleanArray(value, max, field, maxItems = 30) {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new ValidationError(`${field} must contain up to ${maxItems} entries`);
  }
  return value.map(item => cleanString(item, max, field)).filter(Boolean);
}

function cleanNumber(value, max, field, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || (integer && !Number.isInteger(value))) {
    throw new ValidationError(`${field} must be a valid ${integer ? 'whole ' : ''}number between 0 and ${max}`);
  }
  return value;
}

function profileInput(body = {}) {
  const fields = {};
  for (const [field, max] of Object.entries(PROFILE_STRINGS)) {
    if (body[field] !== undefined) fields[field] = cleanString(body[field], max, field);
  }
  for (const [field, max] of Object.entries(PROFILE_ARRAYS)) {
    if (body[field] !== undefined) fields[field] = cleanArray(body[field], max, field);
  }
  for (const [field, max] of Object.entries(PROFILE_NUMBERS)) {
    if (body[field] !== undefined) {
      fields[field] = body[field] === null ? null : cleanNumber(body[field], max, field, field === 'branchCount');
    }
  }
  if (fields.email) fields.email = emailAddress(fields.email);
  return fields;
}

function validateSubmission(account) {
  const missing = REQUIRED_PROFILE.filter(field => !account[field]);
  if (missing.length) throw new ValidationError(`Complete these fields before applying: ${missing.join(', ')}`);
}

function memberOf(account, userId) {
  return account.members.find(member => String(member.user) === String(userId));
}

function accountView(account, role, platform = false) {
  const fields = Object.fromEntries(PROFILE_FIELDS.map(field => [field, account[field]]));
  const managesVerification = platform || MANAGERS.includes(role);
  if (!managesVerification) delete fields.cacNumber;
  return {
    _id: account._id,
    ...fields,
    status: account.status,
    tier: account.tier,
    effectiveTier: account.membershipExpiresAt && account.membershipExpiresAt <= new Date() ? 'business' : account.tier,
    membershipRole: role,
    membershipExpiresAt: account.membershipExpiresAt,
    accountManagerId: platform ? account.accountManagerId : undefined,
    reviewNote: account.reviewNote,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    documents: managesVerification ? account.documents?.map(({ _id, name, contentType, size }) => ({ _id, name, contentType, size })) : undefined,
    history: account.history?.map(({ actor, status, at, note, tier, previousTier }) => ({
      actor: platform ? actor : undefined, status, at, note, tier, previousTier,
    })),
  };
}

module.exports = {
  ROLES, MANAGERS, STATUSES, EDITABLE_STATUSES, REVIEW_TRANSITIONS, PROFILE_STRINGS,
  cleanString, cleanArray, cleanNumber, emailAddress, profileInput, validateSubmission, memberOf, accountView,
};
