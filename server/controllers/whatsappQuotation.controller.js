'use strict';

const Quotation = require('../models/WhatsAppQuotation');
const Claim = require('../models/MarketplacePaymentClaim');
const asyncHandler = require('../utils/asyncHandler');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const { successResponse } = require('../utils/response');

const pageSize = 20;
const quoteIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const validMoney = value => typeof value === 'number' && value >= 0 && Number.isSafeInteger(Math.round(value * 100));
const text = (value, limit = 300) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const objectId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value) ? value : undefined;
const lineReferences = ['subProductId', 'productId', 'sizeId', 'tenantId'];

function normalize(body) {
  const { lines, shippingFee, customer } = body ?? {};
  if (!Array.isArray(lines) || lines.length > 200 || (shippingFee !== null && !validMoney(shippingFee))) {
    throw new ValidationError('Provide up to 200 quotation lines and a valid delivery fee');
  }

  let subtotalMinor = 0;
  const normalizedLines = lines.map(line => {
    const { lineType, quantity, unitPrice } = line ?? {};
    if (!['product', 'section', 'note'].includes(lineType)) {
      throw new ValidationError('Invalid quotation line');
    }
    const productName = text(line.productName);
    const description = text(line.description, 1000);
    if (lineType !== 'product') return { lineType, productName, description };
    if (!productName || !Number.isSafeInteger(quantity) || quantity < 1 || !validMoney(unitPrice) || unitPrice <= 0) {
      throw new ValidationError('Select a priced product and a whole quantity for each product line');
    }
    const priceMinor = Math.round(unitPrice * 100);
    subtotalMinor += priceMinor * quantity;
    return {
      lineType, productName, description, quantity, unitPrice: priceMinor / 100,
      sizeName: text(line.sizeName), tenantName: text(line.tenantName),
      ...Object.fromEntries(lineReferences.flatMap(field => objectId(line[field]) ? [[field, line[field]]] : [])),
    };
  });

  const shippingMinor = shippingFee === null ? 0 : Math.round(shippingFee * 100);
  const totalMinor = subtotalMinor + shippingMinor;
  if (subtotalMinor <= 0 || !Number.isSafeInteger(totalMinor)) {
    throw new ValidationError('Add at least one priced product and check the quotation total');
  }
  const pin = body.delivery?.pin;
  const validPin = Number.isFinite(pin?.lat) && Number.isFinite(pin?.lon) && Math.abs(pin.lat) <= 90 && Math.abs(pin.lon) <= 180;
  return {
    lines: normalizedLines,
    customer: Object.fromEntries(['fullName', 'email', 'phone', 'addressLine1', 'city', 'state', 'country']
      .map(field => [field, text(customer?.[field])])),
    shippingFee: shippingFee === null ? null : shippingMinor / 100,
    subtotal: subtotalMinor / 100,
    total: totalMinor / 100,
    ...(body.delivery && { delivery: {
      zipCode: text(body.delivery.zipCode, 24),
      ...(validPin && { pin: { lat: pin.lat, lon: pin.lon } }),
    } }),
  };
}

exports.save = asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!quoteIdPattern.test(id)) throw new ValidationError('Invalid quotation reference');
  const draft = normalize(req.body);
  if (req.body?.customerId !== undefined) {
    const customer = await require('../services/whatsappCustomers').resolveQuotationCustomer(draft.customer, req.body.customerId);
    draft.customerAccount = customer._id;
  }
  const filter = { _id: id, createdBy: req.user._id };
  let quote;
  try {
    quote = await Quotation.findOneAndUpdate(filter, {
      $setOnInsert: { ...draft, createdAt: new Date() },
    }, { upsert: true, new: true, runValidators: true }).select('-createdBy -__v').lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    quote = await Quotation.findOne(filter).select('-createdBy -__v').lean();
    if (!quote) throw new NotFoundError('Quotation not found');
  }
  successResponse(res, { quote }, 'Quotation saved');
});

exports.update = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const revision = req.body?.revision;
  if (!quoteIdPattern.test(id) || !Number.isSafeInteger(revision) || revision < 0) {
    throw new ValidationError('Invalid quotation reference or revision');
  }
  const draft = normalize(req.body);
  const current = await Quotation.findById(id).lean();
  if (!current) throw new NotFoundError('Quotation not found');
  const staleMessage = 'This quotation changed. Reload saved quotations before editing again.';
  if ((current.revision ?? 0) !== revision) throw new ConflictError(staleMessage);
  if (current.paymentLocked || await Claim.exists({ quotation: id })) {
    throw new ConflictError('This quotation is locked because a payment has been started.');
  }
  const selected = req.body.customerId;
  const currentAccount = current.customerAccount ? String(current.customerAccount) : null;
  if (selected !== undefined && selected !== currentAccount) {
    draft.customerAccount = selected === null ? null
      : (await require('../services/whatsappCustomers').resolveQuotationCustomer(draft.customer, selected))._id;
  } else if (currentAccount && draft.customer.email !== (current.customer?.email ?? '')) {
    throw new ConflictError('The email on a quotation linked to a customer account cannot be changed.');
  }

  const quote = await Quotation.findOneAndUpdate({
    _id: id,
    revision: revision === 0 ? { $in: [0, null] } : revision,
    paymentLocked: { $ne: true },
    customerAccount: current.customerAccount ?? null,
  }, {
    $set: draft, $inc: { revision: 1 },
  }, { returnDocument: 'after', runValidators: true, overwriteImmutable: true }).select('-createdBy -__v').lean();
  if (!quote) throw new ConflictError(staleMessage);
  successResponse(res, { quote }, 'Quotation updated');
});

exports.get = asyncHandler(async (req, res) => {
  const id = req.params.id;
  if (!quoteIdPattern.test(id)) throw new ValidationError('Invalid quotation reference');
  const quote = await Quotation.findById(id).select('-createdBy -__v').lean();
  if (!quote) throw new NotFoundError('Quotation not found');
  res.set('Cache-Control', 'private, no-store');
  successResponse(res, { quote: { ...quote, paymentLocked: Boolean(quote.paymentLocked || await Claim.exists({ quotation: id })) } });
});

exports.list = asyncHandler(async (req, res) => {
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    throw new ValidationError('Invalid quotation page');
  }
  const quotes = await Quotation.find({ business: null }).sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * pageSize).limit(pageSize + 1).select('-createdBy -__v').lean();
  const visibleQuotes = quotes.slice(0, pageSize);
  const legacyIds = visibleQuotes.filter(quote => !quote.paymentLocked).map(quote => quote._id);
  const withClaims = new Set(legacyIds.length
    ? await Claim.distinct('quotation', { quotation: { $in: legacyIds } })
    : []);
  successResponse(res, {
    quotes: visibleQuotes.map(quote => ({ ...quote, paymentLocked: Boolean(quote.paymentLocked || withClaims.has(quote._id)) })),
    hasMore: quotes.length > pageSize,
  });
});

exports.paymentLink = asyncHandler(async (req, res) => {
  if (!quoteIdPattern.test(req.params.id)) throw new ValidationError('Invalid quotation reference');
  const payment = await require('../services/whatsappQuotationPayment').generate(req.params.id, { preferCustomerLink: true });
  successResponse(res, { payment }, 'Quotation payment retrieved');
});
