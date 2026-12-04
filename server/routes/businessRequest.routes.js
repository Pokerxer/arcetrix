'use strict';

const { Router } = require('express');
const mongoose = require('mongoose');
const { isObjectIdOrHexString, Types } = mongoose;
const rateLimit = require('express-rate-limit');
const BusinessRequest = require('../models/BusinessRequest');
const Product = require('../models/Product');
const { protect } = require('../middleware/auth.middleware');
const { requireBusinessMember, requireBusinessAdmin } = require('../middleware/businessAccount.middleware');
const { ValidationError, NotFoundError, ConflictError, ForbiddenError } = require('../utils/errors');
const requestInput = require('../services/businessRequest.service');
const BusinessAccount = require('../models/BusinessAccount');
const Sourcing = require('../models/businessSourcing');
const asyncHandler = require('../utils/asyncHandler');
const { businessOverview } = require('../services/businessRequestOverview');
const { receiveFile, suggestItems, sendFile, requireAttachment, pastedAttachment } = require('../services/businessRequestAttachments');
const { eligibleCatalogue, catalogueImage, fillMissingCatalogueImages, matchCatalogueItems } = require('../services/businessRequestCatalogue');

const router = Router();
const customer = '/organizations/:orgId/requests';
const ops = '/admin/requests';
const writers = ['owner', 'admin', 'procurement_manager', 'purchasing_officer'];
const member = requireBusinessMember();
const writer = [requireBusinessMember(writers), (req, res, next) => {
  next(req.businessOrganization.status === 'suspended' ? new ForbiddenError('This business account is suspended.') : undefined);
}];
const approvedWriter = requireBusinessMember(writers, { approved: true });
const admin = [protect, requireBusinessAdmin];
const projection = '-attachments.data';
const limiter = (limit, minutes) => rateLimit({
  limit, windowMs: minutes * 60 * 1000,
  standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
const writeLimit = limiter(60, 15);
const uploadLimit = limiter(10, 30);
// Staff create a procurement request for a business that is not registered on
// the platform: a lightweight walk-in account (no members, no billing) carries
// the request through the same sourcing → quotation → payment pipeline.
const walkInFields = ['registeredName', 'tradingName', 'contactName', 'email', 'phone', 'address', 'state', 'city'];

async function createWalkIn(req, res) {
  const body = req.body || {};
  const business = body.business || {};
  const details = {};
  for (const field of walkInFields) {
    const value = typeof business[field] === 'string' ? business[field].trim() : '';
    if (!value && field === 'registeredName') throw new ValidationError('Enter the business name.');
    if (value) details[field] = requestInput.cleanText(value, { registeredName: 160, tradingName: 160, contactName: 140, email: 254, phone: 40, address: 400, state: 100, city: 100 }[field] ?? 200, field);
  }
  // Only the business name is required; contact details can be captured later
  // (quotation delivery by email/WhatsApp and payment links need them).
  if (details.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) throw new ValidationError('Enter a valid business email');
  const fields = await inputOf(body.request || {});
  // Product lines are optional: leave them off and use the request page's
  // scan-and-match upload instead. Walk-in lines are alternatives-open: staff
  // authored the request and match free-text names to catalogue products
  // freely during sourcing.
  if (!fields.title || !fields.deliveryAddress) throw new ValidationError('Enter the request title and delivery address.');
  fields.items = (fields.items || []).map(line => ({ ...line, allowAlternatives: true }));

  const account = await BusinessAccount.create([{
    ...details, status: 'walk_in', tier: 'business', members: [],
    history: [{ status: 'walk_in', actor: req.user._id, at: new Date(), note: 'Walk-in order intake' }],
  }]);
  const request = await BusinessRequest.create({
    ...fields, organization: account[0]._id, createdBy: req.user._id,
    status: 'under_review',
    statusHistory: [history(req, 'under_review', 'Walk-in order intake')],
  });
  await require('../utils/auditLog').logAudit({
    req, action: 'BUSINESS_WALKIN_CREATED', actionCategory: 'create',
    targetType: 'BusinessRequest', targetId: request._id,
    changes: { after: { organization: String(account[0]._id), business: details.registeredName } },
  });
  send(res, { ...requestInput.publicRequest(request.toObject()), business: { _id: String(account[0]._id), registeredName: details.registeredName, status: 'walk_in' } }, 201);
}

const requestStages = new Map([
  ['drafts', ['draft']],
  ['active', requestInput.activeRequestStatuses],  ['quotations', ['quotation_sent', 'customer_reviewing']],
  ['payments', ['quotation_accepted', 'awaiting_payment', 'partially_paid']],
  ['deliveries', requestInput.deliveryStatuses],
]);

// Every staff-visible status belongs to exactly one stage tab, so no request
// can fall between tabs: a rejected quotation goes back to review, a revision
// request back to sourcing, and confirmed payments wait in procurement.
const adminRequestStages = new Map([
  ['review', ['submitted', 'under_review', 'quotation_rejected']],
  ['sourcing', ['sourcing_in_progress', 'awaiting_supplier_quotations', 'quotation_being_prepared', 'revision_requested']],
  ['quotations', requestStages.get('quotations')],
  ['payments', requestStages.get('payments')],
  ['procurement', ['payment_confirmed', 'procurement_in_progress']],
  ['deliveries', requestInput.deliveryStatuses],
  ['closed', ['delivered', 'completed', 'cancelled', 'expired']],
]);
// The staff queue only renders these fields; leave history, notes and
// attachment metadata to the detail endpoint.
const adminListFields = 'title organization status items._id items.lineType recurrence deliveryDate createdAt updatedAt';
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function adminStageCounts(filter) {
  const { status: _ignored, ...scope } = filter;
  const rows = await BusinessRequest.aggregate([
    { $match: { ...scope, status: { $ne: 'draft' } } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = new Map(rows.map(({ _id, count }) => [_id, count]));
  const counts = { all: rows.reduce((total, { count }) => total + count, 0) };
  for (const [stage, statuses] of adminRequestStages) {
    counts[stage] = statuses.reduce((total, status) => total + (byStatus.get(status) || 0), 0);
  }
  return counts;
}

const send = (res, data, status = 200) => res.status(status).json({ success: true, data });
const history = (req, status, note) => ({ status, actor: req.user._id, at: new Date(), note });

router.param('requestId', (req, res, next, id) => {
  next(isObjectIdOrHexString(id) ? undefined : new NotFoundError('Request not found.'));
});
router.param('attachmentId', (req, res, next, id) => {
  next(isObjectIdOrHexString(id) ? undefined : new NotFoundError('Attachment not found.'));
});

function scoped(req) {
  return { _id: req.params.requestId, organization: req.businessOrganization._id };
}

async function findRequest(filter, { staff = false } = {}) {
  const query = BusinessRequest.findOne(filter).select(projection);
  if (staff) query.populate('organization', '_id registeredName');
  const row = await query.lean();
  if (!row) throw new NotFoundError('Request not found.');
  return row;
}

async function inputOf(body) {
  const fields = requestInput.normalizeRequest(body);
  const ids = [...new Set((fields.items || []).map(({ product }) => product?.toLowerCase()).filter(Boolean))];
  if (ids.length) {
    const products = await Product.find({
      _id: { $in: ids }, ...eligibleCatalogue(),
    }).select('name images').lean();
    const catalogue = new Map(products.map(product => [String(product._id), product]));
    for (const row of fields.items) {
      if (!row.product) continue;
      const product = catalogue.get(row.product.toLowerCase());
      if (!product) throw new ValidationError('A selected catalogue product is unavailable. Add it as a custom item.');
      row.name = product.name;
      row.image = catalogueImage(product);
    }
  }
  return fields;
}

async function list(req, res, organization) {
  const { q, status, stage, recurring, template } = req.query;
  const page = Math.min(1000, Math.max(1, parseInt(req.query.page, 10) || 1));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const filter = organization ? { organization } : { isTemplate: { $ne: true }, status: { $ne: 'draft' } };
  const selectedStatus = typeof status === 'string' && status && (status !== 'draft' || organization) ? status : '';
  const stageStatuses = organization
    ? template !== 'true' && requestStages.get(stage)
    : adminRequestStages.get(stage);
  if (selectedStatus) filter.status = selectedStatus;
  else if (stageStatuses) filter.status = { $in: stageStatuses };
  if (recurring === 'true') filter['recurrence.frequency'] = { $exists: true };
  if (organization && template === 'true') filter.isTemplate = true;
  if (organization && template === 'false') filter.isTemplate = { $ne: true };
  if (typeof q === 'string' && q.trim()) {
    const match = { $regex: escapeRegex(q.trim().slice(0, 80)), $options: 'i' };
    filter.$or = [{ title: match }, { 'items.name': match }];
    if (!organization) {
      // Staff also find requests by the business that placed them.
      const accounts = await BusinessAccount.find({ $or: [{ registeredName: match }, { tradingName: match }] })
        .select('_id').limit(200).lean();
      if (accounts.length) filter.$or.push({ organization: { $in: accounts.map(({ _id }) => _id) } });
    }
  }
  const query = BusinessRequest.find(filter).select(organization ? projection : adminListFields)
    .sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
  if (!organization) query.populate('organization', '_id registeredName');
  const [rows, total, stageCounts] = await Promise.all([
    query.lean(), BusinessRequest.countDocuments(filter),
    organization ? undefined : adminStageCounts(filter),
  ]);
  res.json({
    success: true, data: organization ? rows.map(requestInput.publicRequest) : rows,
    pagination: { page, limit, total },
    ...(stageCounts && { stageCounts }),
  });
}

async function update(filter, fields, { status, actor, note, session } = {}) {
  const change = { $inc: { revision: 1 } };
  if (fields) change.$set = fields;
  if (status) {
    change.$set = { ...change.$set, status };
    change.$push = { statusHistory: { status, actor, note, at: new Date() } };
  }
  const saved = await BusinessRequest.findOneAndUpdate(filter, change, {
    new: true, runValidators: true, session,
  }).select(projection).lean();
  if (!saved) throw new ConflictError('The request changed. Refresh and try again.');
  return saved;
}

async function create(req, res, fields) {
  const newRequest = await BusinessRequest.create({
    ...fields, organization: req.businessOrganization._id, createdBy: req.user._id,
    statusHistory: [history(req, 'draft')],
  });
  return send(res, requestInput.publicRequest(newRequest.toObject()), 201);
}

router.get('/organizations/:orgId/overview', protect, member, async (req, res) => {
  const { _id, accountManagerId } = req.businessOrganization;
  send(res, await businessOverview(_id, accountManagerId));
});
router.get(customer, protect, member, (req, res) => list(req, res, req.businessOrganization._id));
router.post(customer, protect, writer, writeLimit, async (req, res) => create(req, res, await inputOf(req.body)));
router.get(`${customer}/:requestId`, protect, member, async (req, res) => {
  const row = await findRequest(scoped(req));
  const items = await fillMissingCatalogueImages(row.items);
  send(res, requestInput.publicRequest({ ...row, items }));
});
router.patch(`${customer}/:requestId`, protect, writer, writeLimit, async (req, res) => {
  await findRequest(scoped(req));
  const fields = await inputOf(req.body);
  const saved = await update({ ...scoped(req), status: 'draft' }, fields);
  send(res, requestInput.publicRequest(saved));
});
router.post(`${ops}/walk-in`, ...admin, writeLimit, asyncHandler((req, res) => createWalkIn(req, res)));
router.post(`${customer}/:requestId/submit`, protect, approvedWriter, writeLimit, async (req, res) => {  const request = await findRequest(scoped(req));
  if (request.status === 'submitted') return send(res, requestInput.publicRequest(request));
  requestInput.validateSubmission(request);
  const saved = await update({ ...scoped(req), status: 'draft', revision: request.revision }, null, {
    status: 'submitted', actor: req.user._id,
  });
  return send(res, requestInput.publicRequest(saved));
});
router.post(`${customer}/:requestId/duplicate`, protect, writer, writeLimit, async (req, res) => {
  const { title, purpose, deliveryAddress, guests, budget, notes, allowPartial, substitutionPreference,
    packagingRequirements, items } = await findRequest(scoped(req));
  return create(req, res, {
    title: title?.slice(0, 150) ? `${title.slice(0, 150)} (copy)` : '', purpose, deliveryAddress,
    guests, budget, notes, allowPartial, substitutionPreference, packagingRequirements,
    items: items.filter(requestInput.isProductLine).map(({ _id, lineType, ...item }) => item), isTemplate: req.body?.isTemplate === true,
  });
});
router.delete(`${customer}/:requestId`, protect, writer, writeLimit, async (req, res) => {
  await findRequest(scoped(req));
  const result = await BusinessRequest.deleteOne({ ...scoped(req), status: 'draft' });
  if (!result.deletedCount) throw new ConflictError('Only drafts and saved lists can be deleted.');
  send(res, { deleted: true });
});

async function attachList(req, res, source) {
  const filter = scoped(req);
  await findRequest(filter);
  const file = { ...source, _id: new Types.ObjectId() };
  const result = await BusinessRequest.updateOne({
    ...filter, status: 'draft', 'attachments.2': { $exists: false },
  }, { $push: { attachments: file }, $inc: { revision: 1 } });
  if (!result.modifiedCount) throw new ConflictError('Only drafts with fewer than three attachments can accept a file.');
  return scanResponse(res, file, 201);
}

// Staff mirror of attachList for walk-in procurement: attach the supplier's
// list to an active request (not drafts) and return the scan-and-match rows.
const itemEditStages = ['submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations', 'quotation_being_prepared', 'revision_requested'];

async function attachStaffList(req, res, source) {
  const record = await findRequest({ _id: req.params.requestId, status: { $ne: 'draft' } });
  if (record.acceptedQuote || !itemEditStages.includes(record.status) || (record.attachments || []).length >= 3) {
    throw new ConflictError('This request is no longer accepting product lists.');
  }
  const file = { ...source, _id: new Types.ObjectId() };
  const result = await BusinessRequest.updateOne({
    _id: record._id, revision: record.revision, 'attachments.2': { $exists: false },
  }, { $push: { attachments: file }, $inc: { revision: 1 } });
  if (!result.modifiedCount) throw new ConflictError('The request changed. Refresh and try again.');
  return scanResponse(res, file, 201);
}

// Append staff-entered or reviewed scan-and-match rows as request lines.
async function appendItems(req, res) {
  const record = await findRequest({ _id: req.params.requestId, status: { $ne: 'draft' } });
  if (record.acceptedQuote || !itemEditStages.includes(record.status)) {
    throw new ConflictError('This request is no longer accepting product lines.');
  }
  const rows = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!rows.length || rows.length > 200) throw new ValidationError('Add the reviewed product lines.');
  const fields = await inputOf({ items: rows });
  // Walk-in sourcing always matches catalogue products freely (see createWalkIn);
  // record that on appended lines too so Products and Sourcing agree.
  const account = await BusinessAccount.findById(record.organization).select('status').lean();
  if (account?.status === 'walk_in') fields.items = fields.items.map(line => ({ ...line, allowAlternatives: true }));
  const saved = await update({ _id: record._id, revision: record.revision }, {
    items: [...record.items, ...fields.items],
  }, {
    status: record.status, actor: req.user._id,
    note: req.body?.source === 'manual' ? 'Product lines added by staff.' : 'Product lines added from the scanned list.',
  });
  send(res, saved);
}
router.post(`${ops}/:requestId/items`, ...admin, writeLimit, appendItems);

// ── Order-line editing (staff) ────────────────────────────────────────────────
// Lines stay editable while the request can still be sourced. Every write is
// guarded by the revision the staff member loaded, so concurrent edits conflict
// instead of overwriting each other.
async function editableRequest(req) {
  const record = await findRequest({ _id: req.params.requestId, status: { $ne: 'draft' } });
  if (record.acceptedQuote || !itemEditStages.includes(record.status)) {
    throw new ConflictError('This request is no longer accepting line changes.');
  }
  return record;
}

function lineIndex(record, itemId) {
  const index = record.items.findIndex(line => String(line._id) === String(itemId));
  if (index < 0) throw new NotFoundError('Request line not found.');
  return index;
}

async function saveLines(req, record, items, note) {
  return update({ _id: record._id, revision: record.revision }, { items }, {
    status: record.status, actor: req.user._id, note,
  });
}

async function catalogueSearch(req, res) {
  await editableRequest(req);
  const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  if (term.length < 2) return send(res, []);
  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const products = await Product.find({
    ...eligibleCatalogue(), $or: [{ name: pattern }, { sku: pattern }, { barcode: pattern }],
  }).select('name sku images').sort({ name: 1, _id: 1 }).limit(20).maxTimeMS(2000).lean();
  send(res, products.map(product => ({
    _id: product._id, name: product.name, sku: product.sku, image: catalogueImage(product),
  })));
}

async function editLine(req, res) {
  const record = await editableRequest(req);
  const index = lineIndex(record, req.params.itemId);
  const line = record.items[index];
  const body = req.body || {};
  let next;
  if (!requestInput.isProductLine(line)) {
    next = { ...line, ...requestInput.normalizeLine({ lineType: line.lineType, name: body.name }) };
  } else {
    // Re-quantifying a sourced line would leave allocations against the old
    // quantity, so it is only possible until the line has been sourced.
    if (await Sourcing.exists({ request: record._id, itemId: line._id })) {
      throw new ConflictError('This line is already sourced. Change the allocation in Sourcing instead.');
    }
    const normalized = requestInput.normalizeLine({
      ...line, product: line.product && String(line.product), quantity: body.quantity,
    });
    next = { ...line, quantity: normalized.quantity };
  }
  const items = record.items.map((entry, at) => at === index ? next : entry);
  send(res, await saveLines(req, record, items, 'Request line edited by staff.'));
}

async function removeLine(req, res) {
  const record = await editableRequest(req);
  const index = lineIndex(record, req.params.itemId);
  const removed = record.items[index];
  const saved = await saveLines(req, record, record.items.filter((_, at) => at !== index),
    `Request line removed by staff: ${removed.name}.`);
  // The line no longer exists, so its sourcing draft is meaningless.
  await Sourcing.deleteMany({ request: record._id, itemId: removed._id });
  send(res, saved);
}

async function reorderLines(req, res) {
  const record = await editableRequest(req);
  const order = Array.isArray(req.body?.order) ? req.body.order.map(String) : [];
  const byId = new Map(record.items.map(line => [String(line._id), line]));
  if (order.length !== byId.size || new Set(order).size !== order.length || order.some(id => !byId.has(id))) {
    throw new ValidationError('Send every request line exactly once.');
  }
  send(res, await saveLines(req, record, order.map(id => byId.get(id)), 'Request lines reordered by staff.'));
}

router.get(`${ops}/:requestId/catalogue`, ...admin, asyncHandler(catalogueSearch));
router.put(`${ops}/:requestId/items/order`, ...admin, writeLimit, asyncHandler(reorderLines));
router.patch(`${ops}/:requestId/items/:itemId`, ...admin, writeLimit, asyncHandler(editLine));
router.delete(`${ops}/:requestId/items/:itemId`, ...admin, writeLimit, asyncHandler(removeLine));
router.post(`${ops}/:requestId/attachments`, ...admin, uploadLimit, receiveFile, (req, res) => {
  return attachStaffList(req, res, requireAttachment(req.file));
});
router.post(`${ops}/:requestId/attachments/text`, ...admin, uploadLimit, (req, res) => {
  return attachStaffList(req, res, pastedAttachment(req.body?.text));
});

async function scanResponse(res, file, status) {
  const { data, ...attachment } = file;
  const items = await suggestItems(file).catch(() => []);
  let matches;
  try {
    matches = await matchCatalogueItems(items);
  } catch {
    return send(res, { attachment, items, catalogueMatchUnavailable: true }, status);
  }
  return send(res, { attachment, items: matches }, status);
}

router.post(`${customer}/:requestId/attachments`, protect, writer, uploadLimit, receiveFile, (req, res) => {
  return attachList(req, res, requireAttachment(req.file));
});
router.post(`${customer}/:requestId/attachments/text`, protect, writer, uploadLimit, (req, res) => {
  return attachList(req, res, pastedAttachment(req.body?.text));
});

function loadAttachment(req, filter) {
  const attachmentId = new Types.ObjectId(req.params.attachmentId);
  return BusinessRequest.findOne({ ...filter, 'attachments._id': attachmentId }, {
    attachments: { $elemMatch: { _id: attachmentId } },
  }).schemaLevelProjections(false);
}

async function download(req, res, filter) {
  return sendFile(res, await loadAttachment(req, filter));
}

router.get(`${customer}/:requestId/attachments/:attachmentId`, protect, member,
  (req, res) => download(req, res, scoped(req)));
router.post(`${customer}/:requestId/attachments/:attachmentId/scan`, protect, writer, uploadLimit, async (req, res) => {
  const row = await loadAttachment(req, { ...scoped(req), status: 'draft' });
  const file = row?.attachments?.[0];
  if (!file?.data) throw new NotFoundError('Attachment not found in this draft.');
  return scanResponse(res, { _id: file._id, name: file.name, contentType: file.contentType, size: file.size, data: file.data }, 200);
});
router.delete(`${customer}/:requestId/attachments/:attachmentId`, protect, writer, writeLimit, async (req, res) => {
  const filter = scoped(req);
  await findRequest(filter);
  const attachmentId = new Types.ObjectId(req.params.attachmentId);
  const result = await BusinessRequest.updateOne({
    ...filter, status: 'draft', 'attachments._id': attachmentId,
  }, { $pull: { attachments: { _id: attachmentId } }, $inc: { revision: 1 } });
  if (!result.modifiedCount) throw new ConflictError('The file is unavailable or the request is no longer a draft.');
  send(res, { deleted: true });
});

router.get('/admin/overview', ...admin, async (req, res) => send(res, await businessOverview()));
router.get(ops, ...admin, (req, res) => list(req, res));
router.get(`${ops}/:requestId`, ...admin, async (req, res) => {
  const row = await findRequest({ _id: req.params.requestId, status: { $ne: 'draft' } }, { staff: true });
  send(res, { ...row, allowedStatuses: requestInput.manageableStatuses(row.status) });
});
router.patch(`${ops}/:requestId`, ...admin, async (req, res) => {
  const row = await findRequest({ _id: req.params.requestId, status: { $ne: 'draft' } });
  const { status, note, items } = req.body || {};
  if (items !== undefined) {
    if (row.items.length || !['submitted', 'under_review', 'sourcing_in_progress'].includes(row.status)) {
      throw new ConflictError('This request already has line items or has progressed past transcription.');
    }
    const fields = await inputOf({ items });
    if (!fields.items.length) throw new ValidationError('Add at least one product.');
    const saved = await update({ _id: row._id, status: row.status, revision: row.revision, 'items.0': { $exists: false } }, fields, {
      status: row.status, actor: req.user._id, note: 'Added items from the submitted list.',
    });
    return send(res, saved);
  }
  if (!requestInput.canManageStatus(row.status, status)) throw new ConflictError('That status change is unavailable.');
  const fields = {
    status, actor: req.user._id, note: note === undefined ? undefined : requestInput.cleanText(note, 2000, 'status note'),
  };
  const scope = { _id: row._id, status: row.status };
  if (!row.acceptedQuote) return send(res, await update(scope, null, fields));
  const session = await mongoose.startSession();
  try {
    const saved = await session.withTransaction(async () => {
      const changed = await update(scope, null, { ...fields, session });
      const { syncFulfillmentOrder } = require('../services/businessCommercePayments');
      await syncFulfillmentOrder(changed, status, session);
      return changed;
    });
    // After commit: the buyer hears about the order steps that matter.
    void require('../services/businessCommercePayments').notifyFulfilment({
      _id: row._id, organization: row.organization, acceptedQuote: row.acceptedQuote,
    }, status);
    return send(res, saved);
  } finally {
    await session.endSession();
  }
});
router.get(`${ops}/:requestId/attachments/:attachmentId`, ...admin,
  (req, res) => download(req, res, { _id: req.params.requestId, status: { $ne: 'draft' } }));

module.exports = router;
module.exports.__test = { createWalkIn, attachStaffList, appendItems, catalogueSearch, editLine, removeLine, reorderLines };
