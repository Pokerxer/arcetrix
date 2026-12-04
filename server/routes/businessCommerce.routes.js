'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { protect } = require('../middleware/auth.middleware');
const { requireBusinessMember, requireBusinessAdmin } = require('../middleware/businessAccount.middleware');
const handler = require('../utils/asyncHandler');
const { successResponse, paginatedResponse } = require('../utils/response');
const { ValidationError } = require('../utils/errors');
const Quotation = require('../models/WhatsAppQuotation');
const quotes = require('../services/businessCommerceQuotes');
const delivery = require('../services/businessQuoteDelivery');
const payments = require('../services/businessCommercePayments');

const router = express.Router();
const adminPath = '/admin/requests/:requestId/quotes';
const memberPath = '/organizations/:orgId/requests/:requestId/quotes';
const decisionRoles = ['owner', 'admin', 'procurement_manager', 'finance_approver'];
const paymentRoles = ['owner', 'admin', 'accountant', 'finance_approver'];
const issueLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
const verifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

function lookup(req) {
  return quotes.loadQuote(req.params.requestId, req.businessOrganization?._id, req.params.quoteId);
}

const list = (admin = false) => handler(async (req, res) => {
  const filter = quotes.quoteScope(req.params.requestId, req.businessOrganization?._id);
  if (!admin) filter['business.status'] = { $ne: 'draft' };
  const rows = await Quotation.find(filter).sort({ 'business.version': -1 }).limit(100).lean();
  successResponse(res, rows.map(quote => quotes.view(quote, { admin })));
});

const adminQueue = filter => handler(async (req, res) => {
  const limit = Number(req.query.limit ?? 30);
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(page) || page < 1 || page > 1000) {
    throw new ValidationError('Provide valid quotation pagination');
  }
  const [rows, total] = await Promise.all([
    Quotation.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Quotation.countDocuments(filter),
  ]);
  paginatedResponse(res, rows.map(quote => quotes.view(quote, { admin: true })), { limit, page, total });
});

const invoice = handler(async (req, res) => {
  const quote = await lookup(req);
  successResponse(res, { ...await payments.invoice(quote), quote: quotes.view(quote) });
});

const verify = handler(async (req, res) => {
  const quote = await lookup(req);
  await payments.verify(quote, req.body?.reference);
  successResponse(res, quotes.view(await lookup(req), { admin: !req.businessOrganization }));
});

router.get('/admin/quotes', protect, requireBusinessAdmin, adminQueue({ 'business.organization': { $type: 'objectId' } }));
router.get('/admin/orders', protect, requireBusinessAdmin, adminQueue({ 'business.order': { $type: 'objectId' } }));
router.get(adminPath, protect, requireBusinessAdmin, list(true));
router.post(adminPath, protect, requireBusinessAdmin, handler(async (req, res) => {
  const quote = await quotes.issue(req.params.requestId, req.user, req.body ?? {});
  successResponse(res, quotes.view(quote, { admin: true }), 'Quotation issued', 201);
}));
router.post(`${adminPath}/drafts`, protect, requireBusinessAdmin, handler(async (req, res) => {
  const quote = await quotes.issue(req.params.requestId, req.user, req.body ?? {}, { draft: true });
  successResponse(res, quotes.view(quote, { admin: true }), 'Quotation saved', 201);
}));
router.post(`${adminPath}/:quoteId/send`, protect, requireBusinessAdmin, issueLimiter, handler(async (req, res) => {
  successResponse(res, await delivery.deliver(await lookup(req), req.user, req.body ?? {}));
}));
router.post(`${adminPath}/:quoteId/verify`, protect, requireBusinessAdmin, verifyLimiter, verify);
router.post(`${adminPath}/:quoteId/invoice/send`, protect, requireBusinessAdmin, issueLimiter, handler(async (req, res) => {
  const quote = await lookup(req);
  await payments.invoice(quote); // NotFoundError until a verified payment created the paid order
  successResponse(res, await delivery.deliverInvoice(quote, req.user, req.body ?? {}));
}));
// Staff record a customer's offline acceptance (walk-in / phone order).
router.post(`${adminPath}/:quoteId/accept`, protect, requireBusinessAdmin, handler(async (req, res) => {
  const quote = await lookup(req);
  const saved = await quotes.respond(quote, req.user, { action: 'accept', ageVerified: true, acceptSubstitutions: true });
  successResponse(res, quotes.view(saved, { admin: true }));
}));
router.post(`${adminPath}/:quoteId/payment`, protect, requireBusinessAdmin, issueLimiter, handler(async (req, res) => {
  successResponse(res, await payments.paymentLink(await lookup(req), req.user, req.body?.installment));
}));
router.post(`${adminPath}/:quoteId/record-payment`, protect, requireBusinessAdmin, verifyLimiter, handler(async (req, res) => {
  const quote = await lookup(req);
  const result = await payments.recordPayment(quote, req.user, req.body ?? {});
  successResponse(res, { ...result, quote: quotes.view(await lookup(req), { admin: true }) });
}));
router.post(`${adminPath}/:quoteId/reset-rejected-payment`, protect, requireBusinessAdmin, verifyLimiter, handler(async (req, res) => {
  await payments.resetRejectedCharge(await lookup(req), req.user);
  successResponse(res, quotes.view(await lookup(req), { admin: true }));
}));
router.get(`${adminPath}/:quoteId/invoice`, protect, requireBusinessAdmin, invoice);
router.get(memberPath, protect, requireBusinessMember(), list());
router.post(`${memberPath}/:quoteId/respond`, protect, requireBusinessMember(decisionRoles, { approved: true }), handler(async (req, res) => {
  const quote = await quotes.respond(await lookup(req), req.user, req.body ?? {});
  successResponse(res, quotes.view(quote));
}));
router.post(`${memberPath}/:quoteId/payment`, protect, requireBusinessMember(paymentRoles, { approved: true }), issueLimiter, handler(async (req, res) => {
  const quote = await lookup(req);
  if (req.body?.method === 'wallet') {
    successResponse(res, await payments.payFromWallet(quote, req.user));
    return;
  }
  successResponse(res, await payments.initialize(quote, req.user, req.body?.installment));
}));
router.post(`${memberPath}/:quoteId/verify`, protect, requireBusinessMember(paymentRoles), verifyLimiter, verify);
router.get(`${memberPath}/:quoteId/invoice`, protect, requireBusinessMember(), invoice);

module.exports = router;
