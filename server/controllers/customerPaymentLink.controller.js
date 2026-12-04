'use strict';

const mongoose = require('mongoose');
const links = require('../services/customerPaymentLink');
const Quotation = require('../models/WhatsAppQuotation');
const Order = require('../models/Order');
const Claim = require('../models/MarketplacePaymentClaim');
const { balanceMinor, KORAPAY_MINIMUM } = require('../services/whatsappInvoiceBalance');
const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');
const { NotFoundError, ValidationError } = require('../utils/errors');

const pageSize = 25;

exports.customerLink = asyncHandler(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.customerId)) throw new ValidationError('Invalid customer');
  const url = await links.get(req.params.customerId, { create: req.method === 'POST', actor: req.user });
  successResponse(res, { url });
});

exports.list = asyncHandler(async (req, res) => {
  await links.authorizeCustomer(req.user, req.params.slug);
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new ValidationError('Invalid payment page');
  const skip = (page - 1) * pageSize;
  const [orders, quotations] = await Promise.all([
    Order.find({
      user: req.user._id, tenant: null, originChannel: 'whatsapp', source: 'manual',
      currency: 'NGN', paymentStatus: 'pending', status: { $nin: ['cancelled', 'failed', 'refunded'] },
    }).select('orderNumber totalAmount whatsappPaymentReceipts placedAt')
      .sort({ placedAt: -1, _id: -1 }).skip(skip).limit(pageSize + 1).lean(),
    Quotation.find({ customerAccount: req.user._id, business: null }).select('total createdAt')
      .sort({ createdAt: -1, _id: -1 }).skip(skip).limit(pageSize + 1).lean(),
  ]);

  const paidQuotes = await Claim.distinct('quotation', {
    provider: 'korapay', account: 'platform', state: 'allocated', quotation: { $in: quotations.map(quote => quote._id) },
  });
  successResponse(res, {
    orders: orders.slice(0, pageSize).map(order => ({
      id: String(order._id), number: order.orderNumber, balance: balanceMinor(order) / 100,
    })),
    quotations: quotations.slice(0, pageSize).map(quote => ({
      id: quote._id, total: quote.total, date: quote.createdAt, paid: paidQuotes.includes(quote._id),
    })),
    minimumAmount: KORAPAY_MINIMUM,
    hasMore: orders.length > pageSize || quotations.length > pageSize,
  });
});

exports.checkout = asyncHandler(async (req, res) => {
  const { slug, kind, id } = req.params;
  await links.authorizeCustomer(req.user, slug);
  if (kind === 'quotation' && /^[a-f0-9-]{36}$/i.test(id)) {
    const result = await require('../services/whatsappQuotationPayment').generate(id, {
      customerId: req.user._id, callbackUrl: links.urlFor(slug),
    });
    return successResponse(res, { url: result.authorizationUrl, paid: result.paid });
  }
  if (kind === 'order' && mongoose.isObjectIdOrHexString(id)) {
    const result = await require('../services/whatsappOrderInvoice').issueInvoice(id, req.user, {
      customerId: req.user._id, amount: req.body?.amount, send: false, provider: 'korapay',
    });
    return successResponse(res, { url: result.authorizationUrl });
  }
  throw new ValidationError('Select a valid order or quotation');
});

exports.verifyQuotation = asyncHandler(async (req, res) => {
  await links.authorizeCustomer(req.user, req.params.slug);
  const reference = req.body?.reference;
  if (typeof reference !== 'string' || !/^dhm-(?:[a-f0-9]{46}|[a-f0-9]{64})$/.test(reference)) {
    throw new ValidationError('Invalid payment reference');
  }
  const claim = await Claim.findById(`korapay:platform:${reference}`).lean();
  if (!claim?.quotation || claim.quotation.startsWith('business-')) throw new NotFoundError('Quotation payment not found');
  await require('../services/whatsappQuotationPayment').settle(claim, req.user._id);
  successResponse(res, { paid: true });
});
