'use strict';

const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { requireBusinessAdmin } = require('../middleware/businessAccount.middleware');
const { isObjectIdOrHexString, Error: MongooseError } = require('mongoose');
const Product = require('../models/Product');
const { eligibleCatalogue } = require('../services/businessRequestCatalogue');
const { escapeRegex } = require('../utils/escapeRegex');
const BusinessRequest = require('../models/BusinessRequest');
const Supplier = require('../models/businessSourcingSupplier');
const Sourcing = require('../models/businessSourcing');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { logAudit } = require('../utils/auditLog');
const { loadMarketplaceOffers } = require('../services/businessSourcingOffers');
const { recommendMarketplaceSourcing, marketplaceLineOptions, catalogueSourceMatch, catalogueVariantMatch, requestedPack, requestedPackSize } = require('../services/businessSourcingRecommendation');
const { calculateSourcing, priceSourcing, checkAllocation, sourcingSellingPrice } = require('../services/businessSourcingPricing');
const { parseSourcingOffer, verifySources, pick } = require('../services/businessSourcingValidation');
const { commitSourcing } = require('../services/businessSourcingCommit');
const BusinessAccount = require('../models/BusinessAccount');
const { isProductLine } = require('../services/businessRequest.service');

// Walk-in requests (staff-created for unregistered businesses) source with
// open substitution: staff authored the lines and match them to catalogue
// products freely.
async function isWalkIn(organization) {
  const account = await BusinessAccount.findById(organization).select('status').lean();
  return account?.status === 'walk_in';
}

const supplierFields = ['name', 'type', 'email', 'phone', 'contactName', 'address', 'categories', 'brands', 'coverage',
  'paymentTerms', 'minimumOrder', 'leadDays', 'status', 'authenticityEvidence', 'notes'];
const sourcingFields = ['status', 'proposedUnitPrice', 'discountPercent', 'packagingCost', 'handlingCost', 'processingCost',
  'minimumMarginPercent', 'overrideReason', 'notes', 'sellingMarkupPercent', 'manualUnitCost', 'manualPackSize', 'packSizeOverride',
  'taxPercent', 'quotedName'];
const mutableRequestStates = [
  'submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations',
  'quotation_being_prepared', 'revision_requested',
];

const vendorPath = '/admin/suppliers';
const sourcingPath = '/admin/requests/:requestId/sourcing';
const privateRoute = [protect, requireBusinessAdmin, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
}];

function parseId(value) {
  if (!isObjectIdOrHexString(value)) throw new NotFoundError('Record not found');
  return value;
}

async function loadRequest(id) {
  const record = await BusinessRequest.findById(parseId(id)).select('organization items status revision acceptedQuote').lean();
  if (!record) throw new NotFoundError('Procurement request not found');
  return record;
}

async function save(document, request) {
  try {
    return request ? await commitSourcing(request, document) : await document.save();
  } catch (error) {
    if (error instanceof MongooseError.VersionError) throw new ConflictError('The record changed. Reload and try again.');
    if (error.code === 11000) throw new ConflictError('A matching record already exists. Reload and try again.');
    throw error;
  }
}

async function storeSupplier(req, res) {
  const id = req.params.supplierId && parseId(req.params.supplierId);
  const supplier = id ? await Supplier.findById(id) : new Supplier({ createdBy: req.user._id });
  if (!supplier) throw new NotFoundError('Supplier not found');
  const previous = supplier.status;
  const input = pick(req.body || {}, supplierFields);
  if (input.email === '') input.email = undefined;
  if (input.name !== undefined) {
    if (typeof input.name !== 'string' || !input.name.trim()) throw new ValidationError('Enter a supplier name');
    supplier.nameKey = input.name.trim().toLowerCase();
  }
  supplier.set(input);
  supplier.updatedBy = req.user._id;
  if (supplier.status === 'verified') {
    if (!supplier.authenticityEvidence) throw new ValidationError('Record the supplier authenticity verification evidence');
    if (previous !== 'verified') {
      supplier.verifiedAt = new Date();
      supplier.verifiedBy = req.user._id;
    }
  }
  await save(supplier);
  await logAudit({
    req,
    action: id ? 'BUSINESS_SUPPLIER_UPDATED' : 'BUSINESS_SUPPLIER_CREATED',
    actionCategory: id ? 'update' : 'create',
    targetType: 'BusinessSourcingSupplier',
    targetId: supplier._id,
    changes: { before: { status: previous }, after: { status: supplier.status } },
  });
  const { nameKey, ...data } = supplier.toObject();
  res.status(id ? 200 : 201).json({ success: true, data });
}

router.get(vendorPath, ...privateRoute, asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 50));
  const status = req.query.status;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().slice(0, 150) : '';
  const filter = {};
  if (['pending', 'verified', 'suspended'].includes(status)) filter.status = status;
  if (q) filter.nameKey = { $regex: '^' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') };
  const [suppliers, total] = await Promise.all([
    Supplier.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Supplier.countDocuments(filter),
  ]);
  res.json({ success: true, data: { suppliers, page, limit, total } });
}));
router.post(vendorPath, ...privateRoute, asyncHandler(storeSupplier));
router.patch(vendorPath + '/:supplierId', ...privateRoute, asyncHandler(storeSupplier));

router.get(sourcingPath, ...privateRoute, asyncHandler(async (req, res) => {
  const record = await loadRequest(req.params.requestId);
  const sourcing = await Sourcing.find({ request: record._id, organization: record.organization }).lean();
  const savedProductIds = sourcing.flatMap(line => line.quotes.map(quote => quote.productId).filter(Boolean));
  const [marketplace, savedProducts] = await Promise.all([
    loadMarketplaceOffers([...record.items.filter(isProductLine).map(item => item.product).filter(Boolean), ...savedProductIds]),
    savedProductIds.length ? Product.find({ ...eligibleCatalogue(), _id: { $in: savedProductIds } }).select('name sku').lean() : [],
  ]);
  const productsById = new Map(savedProducts.map(product => [String(product._id), product]));
  const byItem = new Map(sourcing.map(line => [String(line.itemId), line]));
  const editable = !record.acceptedQuote && mutableRequestStates.includes(record.status);
  res.json({ success: true, data: {
    editable,
    items: record.items.map(item => {
      // Sections and notes keep their place in the order but are never sourced.
      if (!isProductLine(item)) return { itemId: item._id, lineType: item.lineType, requested: item };
      const saved = byItem.get(String(item._id)) || null;
      const selectedProduct = productsById.get(String(saved?.quotes.find(quote => quote.productId)?.productId));
      const marketplaceOffers = marketplace.get(String(selectedProduct?._id ?? item.product)) || [];
      return {
        itemId: item._id, requested: item, sourcing: saved, marketplaceOffers,
        selectedProduct, requestedPackSize: requestedPackSize(item),
        vendorOptions: editable ? marketplaceLineOptions(item, marketplaceOffers, new Date(), selectedProduct) : [],
        recommendation: editable && !saved ? recommendMarketplaceSourcing(item, marketplaceOffers) : null,
      };
    }),
  } });
}));

async function loadEditableItem(req) {
  const record = await loadRequest(req.params.requestId);
  if (record.acceptedQuote || !mutableRequestStates.includes(record.status)) {
    throw new ConflictError('This request is not open for sourcing edits');
  }
  const item = record.items.find(line => String(line._id) === parseId(req.params.itemId));
  if (!item || !isProductLine(item)) throw new NotFoundError('Procurement line not found');
  return { record, item };
}

router.get(sourcingPath + '/:itemId/products', ...privateRoute, asyncHandler(async (req, res) => {
  const { record, item } = await loadEditableItem(req);
  const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  if (term.length < 2) return res.json({ success: true, data: [] });
  const pattern = new RegExp(escapeRegex(term), 'i');
  // Walk-in lines are free-text: the search opens the whole eligible catalogue
  // so staff can match the requested name to a real product.
  const scope = (item.allowAlternatives || await isWalkIn(record.organization)) ? {} : item.product ? { _id: item.product } : {
    name: new RegExp('^' + item.name.trim().split(/\s+/).map(escapeRegex).join('\\s+') + '$', 'i'),
  };
  const products = await Product.find({
    ...eligibleCatalogue(), ...scope, $and: [{ $or: [{ name: pattern }, { sku: pattern }, { barcode: pattern }] }],
  }).select('name sku').sort({ name: 1, _id: 1 }).limit(15).maxTimeMS(2000).lean();
  res.json({ success: true, data: products });
}));

router.get(sourcingPath + '/:itemId/recommendation', ...privateRoute, asyncHandler(async (req, res) => {
  const { record, item } = await loadEditableItem(req);
  const matchItem = (item.allowAlternatives || await isWalkIn(record.organization))
    ? { ...item, allowAlternatives: true } : item;
  const quantity = req.query.quantity === undefined ? item.quantity : Number(req.query.quantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > item.quantity) {
    throw new ValidationError('Enter a whole quantity within the requested quantity');
  }
  const packSize = req.query.packSize === undefined ? undefined : Number(req.query.packSize);
  if (packSize !== undefined && (!Number.isSafeInteger(packSize) || packSize < 1 || packSize > 100_000)) {
    throw new ValidationError('Enter a whole pack size from 1 to 100,000');
  }
  const selected = req.query.productId === undefined ? null : await Product.findOne({
    ...eligibleCatalogue(), _id: parseId(req.query.productId),
  }).select('name').lean();
  if (req.query.productId !== undefined && (!selected || !catalogueSourceMatch(matchItem, selected))) {
    throw new ValidationError('This catalogue product cannot source the requested line');
  }
  const productId = selected?._id ?? item.product;
  const offers = productId ? await loadMarketplaceOffers([productId]) : new Map();
  const marketplaceOffers = offers.get(String(productId)) || [];
  const recommendation = req.query.quantity === undefined ? recommendMarketplaceSourcing(matchItem, marketplaceOffers) : null;
  const vendorOptions = marketplaceLineOptions({ ...matchItem, quantity, sourcingPackSize: packSize }, marketplaceOffers, new Date(), selected)
    .map(option => ({ ...option, status: option.allocatedQuantity === item.quantity ? 'available' : 'partial' }));
  res.json({ success: true, data: {
    marketplaceOffers,
    recommendation: selected && recommendation ? {
      ...recommendation,
      quotes: recommendation.quotes.map(quote => {
        const listing = marketplaceOffers.find(offer => offer.subProductId === quote.subProductId);
        const size = listing.sizes.find(size => size.sizeId === quote.sizeId);
        return { ...quote, ...catalogueVariantMatch(matchItem, selected, size)?.fields };
      }),
    } : recommendation,
    vendorOptions,
  } });
}));

async function prepareSourcing(req) {
  const { record, item } = await loadEditableItem(req);
  const matchItem = (item.allowAlternatives || await isWalkIn(record.organization))
    ? { ...item, allowAlternatives: true } : item;
  const input = req.body || {};
  if (!Array.isArray(input.quotes) || input.quotes.length > 25) {
    throw new ValidationError('Provide up to 25 sourcing offers');
  }
  const scope = { request: record._id, organization: record.organization, itemId: item._id };
  const existing = await Sourcing.findOne(scope);
  if (input.version !== undefined && input.version !== (existing ? existing.__v ?? 0 : null) &&
      !(input.version === 0 && !existing)) {
    throw new ConflictError('The sourcing line changed. Reload and try again.');
  }
  const line = existing || new Sourcing(scope);
  if (input.quotedName != null && (typeof input.quotedName !== 'string' || input.quotedName.trim().length > 200)) {
    throw new ValidationError('Enter a quoted product name of up to 200 characters');
  }
  if (input.quotedName === '') input.quotedName = null;
  if (input.taxPercent != null && (typeof input.taxPercent !== 'number' || !(input.taxPercent >= 0 && input.taxPercent <= 100))) {
    throw new ValidationError('Tax must be a percentage from 0 to 100');
  }
  for (const key of ['sellingMarkupPercent', 'manualUnitCost', 'manualPackSize', 'packSizeOverride']) {
    if (input[key] != null && (typeof input[key] !== 'number' || !Number.isFinite(input[key]))) {
      throw new ValidationError('Markup, manual cost and pack size must be numbers');
    }
  }
  line.set({
    ...pick(input, sourcingFields),
    quotes: input.quotes.map(parseSourcingOffer),
    updatedBy: req.user._id,
  });
  await line.validate();
  const proposal = line.toObject();
  // Walk-in lines match catalogue products freely (staff discretion).
  await verifySources({ ...matchItem, sourcingPackSize: proposal.packSizeOverride }, proposal.quotes);
  // A manually costed line needs no supplier offers: the platform cost stands
  // in as a fully-allocated verified offer so the line can become quotable.
  if (!proposal.quotes.length) {
    if (proposal.manualUnitCost != null && ['available'].includes(proposal.status)) {
      proposal.quotes.push({
        manualCost: true, allocatedQuantity: item.quantity, availableQuantity: item.quantity,
        unitCost: proposal.manualUnitCost, verifiedAt: new Date(),
      });
    }
  } else if (proposal.quotes.every(quote => quote.manualCost)) {
    proposal.quotes = [];
  }
  checkAllocation(matchItem, proposal);
  const packSize = requestedPackSize(item);
  if (requestedPack(item) && proposal.packSizeOverride != null) proposal.manualPackSize = proposal.packSizeOverride;
  else if (packSize != null) proposal.manualPackSize = packSize;
  const hasMarketplacePack = proposal.quotes.some(quote => quote.allocatedQuantity > 0 && quote.unitsPerRequested > 1);
  // A line still being sourced is a draft: staff may save a name, notes or a
  // markup before there is any cost to apply it to. The markup is kept and
  // priced once a vendor or manual cost exists; finished statuses are checked.
  const priceable = proposal.quotes.some(quote => quote.allocatedQuantity > 0) || proposal.manualUnitCost != null;
  if (proposal.status !== 'sourcing' || priceable) {
    if (proposal.sellingMarkupPercent != null && !proposal.manualPackSize && !hasMarketplacePack) {
      throw new ValidationError('Enter units per pack before applying markup');
    }
    proposal.proposedUnitPrice = sourcingSellingPrice(proposal);
  }
  return { record, item, line, proposal };
}

router.post(sourcingPath + '/:itemId/preview', ...privateRoute, asyncHandler(async (req, res) => {
  const { proposal } = await prepareSourcing(req);
  res.json({ success: true, data: calculateSourcing(proposal) });
}));

router.put(sourcingPath + '/:itemId', ...privateRoute, asyncHandler(async (req, res) => {
  const { record, line, proposal } = await prepareSourcing(req);
  line.pricing = priceSourcing(proposal, req.user.role === 'super_admin');
  line.proposedUnitPrice = proposal.proposedUnitPrice;
  line.quotes = proposal.quotes;
  line.overrideBy = line.pricing.belowMinimum ? req.user._id : undefined;
  if (!line.overrideBy) line.overrideReason = undefined;
  await save(line, record);
  await logAudit({
    req,
    action: 'BUSINESS_SOURCING_UPDATED',
    actionCategory: 'update',
    targetType: 'BusinessSourcing',
    targetId: line._id,
    justification: line.overrideReason,
    changes: { after: { status: line.status, allocatedQuantity: line.pricing.allocatedQuantity } },
  });
  res.json({ success: true, data: line });
}));

module.exports = router;
