// server/controllers/whatsappOrder.controller.js
'use strict';
const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');
const { ValidationError } = require('../utils/errors');
const svc = require('../services/whatsappOrderInvoice');
const { getWhatsappOffers } = require('../services/whatsappCatalogueOffers');

exports.getCatalogueOffers = asyncHandler(async (req, res) => {
  const ids = typeof req.query.productIds === 'string' ? req.query.productIds.split(',') : [];
  if (!ids.length || ids.length > 60 || ids.some(id => !/^[a-f0-9]{24}$/i.test(id))) {
    throw new ValidationError('Provide between 1 and 60 valid product IDs');
  }
  successResponse(res, { offers: await getWhatsappOffers([...new Set(ids)]) }, 'Catalogue offers retrieved');
});

exports.validateCatalogueItems = asyncHandler(async (req, res) => {
  const { items } = req.body || {};
  const validId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
  if (!Array.isArray(items) || !items.length || items.length > 60 || items.some(item =>
    !validId(item?.subProductId) || !validId(item?.sizeId) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 ||
    (item.price !== null && item.price !== undefined && !Number.isFinite(item.price)))) {
    throw new ValidationError('Provide between 1 and 60 valid WhatsApp order variants');
  }
  const results = await require('../services/cart.service').validateCartItems(items, { whatsapp: true });
  successResponse(res, { items: results }, 'WhatsApp order items validated');
});

// POST /api/whatsapp-orders/:id/invoice — issue or re-send the invoice (super_admin)
exports.issueInvoice = asyncHandler(async (req, res) => {
  const out = await svc.issueInvoice(req.params.id, req.user, { force: req.body?.force === true, preferCustomerLink: true });
  successResponse(res, {
    invoiceUrl: out.invoiceUrl,
    reference: out.order.invoice?.paymentReference,
    customerPaymentUrl: out.customerPaymentUrl,
    authorizationUrl: out.authorizationUrl,
    resendOnly: out.resendOnly,
    invoice: out.order.invoice,
  }, out.resendOnly ? 'Invoice re-sent' : 'Invoice issued');
});

exports.generateKorapayLink = asyncHandler(async (req, res) => {
  const result = await svc.issueInvoice(req.params.id, req.user, { provider: 'korapay', send: false, preferCustomerLink: true });
  successResponse(res, {
    invoiceUrl: result.invoiceUrl,
    reference: result.order.invoice?.paymentReference,
    customerPaymentUrl: result.customerPaymentUrl,
    authorizationUrl: result.authorizationUrl,
    resendOnly: result.resendOnly,
    invoice: result.order.invoice,
  }, 'KoraPay link ready');
});

exports.verifyKorapayPayment = asyncHandler(async (req, res) => {
  const order = await svc.verifyKorapayForOrder(req.params.id, req.body?.reference, req.user);
  const { paymentStatus, paymentMethod, paymentDetails, paymentReference, paidAt, status, whatsappPaymentReceipts } = order;
  successResponse(res, { payment: { paymentStatus, paymentMethod, paymentDetails, paymentReference, paidAt, status, whatsappPaymentReceipts } }, 'KoraPay payment verified');
});

// GET /api/whatsapp-orders/:id/invoice?token= — public, token-gated page data
exports.getInvoice = asyncHandler(async (req, res) => {
  const data = await svc.publicInvoice(req.params.id, req.query.token);
  res.set('Cache-Control', 'private, no-store');
  successResponse(res, data, 'Invoice retrieved');
});

// POST /api/whatsapp-orders/:id/pay-verify — public settlement of the invoice
// Token OR gateway reference. The token gates the invoice PAGE; the settlement
// itself is fail-closed on the claim binding (claim.order === order._id) plus
// gateway-verified evidence, so a reference-only call — what Korapay's redirect
// may deliver if it rewrites the query string — is still safe.
exports.verifyPayment = asyncHandler(async (req, res) => {
  const { token, reference } = req.body || {};
  if (!token && !reference) throw new ValidationError('Invoice token or payment reference required');
  if (token) {
    // The token gate: publicInvoice throws NotFoundError on a bad token.
    await svc.publicInvoice(req.params.id, token);
  }
  const saved = await svc.verifyAndAttach(req.params.id, reference);
  successResponse(res, { paid: saved.paymentStatus === 'paid', orderNumber: saved.orderNumber, paymentStatus: saved.paymentStatus }, 'Payment confirmed');
});

const customers = require('../services/whatsappCustomers');
exports.listCustomers = asyncHandler(async (req, res) => {
  successResponse(res, { customers: await customers.listCustomers(req.query.search) }, 'Customers retrieved');
});
exports.saveCustomer = asyncHandler(async (req, res) => {
  successResponse(res, { customer: await customers.saveCustomer(req.body) }, 'Customer saved');
});

exports.getCustomerContext = asyncHandler(async (req, res) => {
  successResponse(res, await customers.getCustomerContext(req.params.customerId), 'Customer details retrieved');
});
