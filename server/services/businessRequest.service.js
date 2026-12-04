'use strict';

const { ValidationError } = require('../utils/errors');

const textLimits = {
  title: 160, purpose: 240, deliveryAddress: 1000, notes: 3000,
  substitutionPreference: 240, packagingRequirements: 1000,
};
const lineTextLimits = {
  name: 200, brand: 120, size: 100, packaging: 100, unit: 40, specifications: 1000,
};
const deliveryStatuses = ['ready_for_dispatch', 'out_for_delivery', 'partially_delivered'];

const activeRequestStatuses = [
  'submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations',
  'quotation_being_prepared', 'quotation_sent', 'customer_reviewing', 'revision_requested',
  'quotation_accepted', 'awaiting_payment', 'partially_paid', 'payment_confirmed',
  'procurement_in_progress', ...deliveryStatuses,
];

const transitions = {
  submitted: ['under_review', 'cancelled'],
  under_review: ['sourcing_in_progress', 'awaiting_supplier_quotations', 'quotation_being_prepared', 'cancelled'],
  sourcing_in_progress: ['awaiting_supplier_quotations', 'quotation_being_prepared', 'cancelled'],
  awaiting_supplier_quotations: ['sourcing_in_progress', 'quotation_being_prepared', 'cancelled'],
  quotation_being_prepared: ['sourcing_in_progress', 'cancelled'],
  revision_requested: ['sourcing_in_progress', 'quotation_being_prepared', 'cancelled'],
  quotation_rejected: ['under_review', 'cancelled'],
  payment_confirmed: ['procurement_in_progress'],
  procurement_in_progress: ['ready_for_dispatch'],
  ready_for_dispatch: ['out_for_delivery'],
  out_for_delivery: ['partially_delivered', 'delivered'],
  partially_delivered: ['out_for_delivery', 'delivered'],
  delivered: ['completed'],
};

function cleanText(value, limit, label) {
  if (typeof value !== 'string' || value.length > limit || value.includes('\0')) {
    throw new ValidationError(`Check ${label}.`);
  }
  return value.trim();
}

function pickText(input, limits) {
  const output = {};
  for (const [key, limit] of Object.entries(limits)) {
    if (input[key] !== undefined) output[key] = cleanText(input[key], limit, key);
  }
  return output;
}

function dateString(value) {
  if (value === '' || value === null) return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)
    || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError('Choose a valid date.');
  }
  return value;
}

const presentationLineTypes = ['section', 'note'];
const isProductLine = line => !line?.lineType || line.lineType === 'product';

function normalizeLine(line) {
  if (!line || typeof line !== 'object') throw new ValidationError('Check each requested product.');
  if (line.lineType !== undefined && line.lineType !== 'product') {
    if (!presentationLineTypes.includes(line.lineType)) throw new ValidationError('Choose a product, section or note line.');
    const name = cleanText(line.name, line.lineType === 'note' ? 1000 : 200, line.lineType);
    if (!name) throw new ValidationError(`Enter the ${line.lineType} text.`);
    return { lineType: line.lineType, name };
  }
  const result = pickText(line, lineTextLimits);
  if (!result.name || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 100000) {
    throw new ValidationError('Enter a product name and a whole quantity from 1 to 100,000.');
  }
  if (line.product) {
    if (typeof line.product !== 'string' || !/^[a-f0-9]{24}$/i.test(line.product)) {
      throw new ValidationError('Choose a valid catalogue product.');
    }
    result.product = line.product;
  }
  return { ...result, quantity: line.quantity, allowAlternatives: line.allowAlternatives === true };
}

function normalizeRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('Check your request details.');
  const output = pickText(input, textLimits);
  for (const key of ['deliveryDate', 'eventDate']) {
    if (input[key] !== undefined) output[key] = dateString(input[key]);
  }
  for (const key of ['allowPartial', 'isTemplate']) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== 'boolean') throw new ValidationError(`Check ${key}.`);
    output[key] = input[key];
  }
  for (const key of ['budget', 'guests']) {
    const value = input[key];
    if (value === undefined) continue;
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 1e10
      || (key === 'guests' && !Number.isSafeInteger(value)))) throw new ValidationError(`Check ${key}.`);
    output[key] = value;
  }
  if (input.items !== undefined) {
    if (!Array.isArray(input.items) || input.items.length > 200) throw new ValidationError('Include up to 200 products.');
    output.items = input.items.map(normalizeLine);
  }
  if (input.recurrence !== undefined) {
    const recurrence = input.recurrence;
    if (recurrence === null) output.recurrence = null;
    else {
      if (!['weekly', 'fortnightly', 'monthly'].includes(recurrence?.frequency) || !recurrence.startDate) {
        throw new ValidationError('Choose a frequency and start date.');
      }
      output.recurrence = { frequency: recurrence.frequency, startDate: dateString(recurrence.startDate) };
    }
  }
  return output;
}

function validateSubmission(request) {
  if (request.isTemplate) throw new ValidationError('Duplicate the saved list as a request before submitting.');
  if (!request.title) throw new ValidationError('Enter a request title.');
  if (!request.items?.some(isProductLine) && !request.attachments?.length) throw new ValidationError('Add products or upload your list.');
  if (!request.deliveryAddress) throw new ValidationError('Enter the delivery address.');
}

function canManageStatus(previous, next) {
  return manageableStatuses(previous).includes(next);
}

const manageableStatuses = (status) => Object.hasOwn(transitions, status) ? transitions[status] : [];

function publicRequest(request) {
  const { statusHistory = [], attachments = [], ...fields } = request;
  return {
    ...fields,
    statusHistory: statusHistory.map(({ status, at }) => ({ status, at })),
    attachments: attachments.map(({ _id, name, contentType, size }) => ({ _id, name, contentType, size })),
  };
}

module.exports = {
  deliveryStatuses, activeRequestStatuses, normalizeRequest, normalizeLine, canManageStatus,
  manageableStatuses, validateSubmission, publicRequest, cleanText, isProductLine,
};
