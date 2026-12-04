// server/routes/whatsappOrder.routes.js
'use strict';
const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const { protect, authorize, superAdminOnly } = require('../middleware/auth.middleware');
const controller = require('../controllers/whatsappOrder.controller');
const customerPayments = require('../controllers/customerPaymentLink.controller');
const quotations = require('../controllers/whatsappQuotation.controller');

// Local-memory limiters only (standalone-runtime agreement — no Redis).
const issueLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
const verifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

router.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

router.get('/catalogue/offers', protect, authorize('super_admin', 'admin'), controller.getCatalogueOffers);
router.post('/catalogue/validate', protect, authorize('super_admin', 'admin'), controller.validateCatalogueItems);

router.get('/customers', protect, authorize('super_admin', 'admin'), controller.listCustomers);
router.get('/customers/:customerId/payment-link', protect, superAdminOnly, customerPayments.customerLink);
router.post('/customers/:customerId/payment-link', protect, superAdminOnly, issueLimiter, customerPayments.customerLink);
router.get('/customer-pay/:slug', protect, authorize('customer'), customerPayments.list);
router.post('/customer-pay/:slug/verify-quotation', protect, authorize('customer'), verifyLimiter, customerPayments.verifyQuotation);
router.post('/customer-pay/:slug/:kind/:id', protect, authorize('customer'), issueLimiter, customerPayments.checkout);
router.get('/customers/:customerId', protect, authorize('super_admin', 'admin'), controller.getCustomerContext);
router.post('/customers', protect, authorize('super_admin', 'admin'), controller.saveCustomer);

router.get('/quotations', protect, authorize('super_admin', 'admin'), quotations.list);
router.get('/quotations/:id', protect, authorize('super_admin', 'admin'), quotations.get);
router.put('/quotations/:id', protect, authorize('super_admin', 'admin'), quotations.save);
router.patch('/quotations/:id', protect, authorize('super_admin', 'admin'), quotations.update);
router.post('/quotations/:id/korapay-link', protect, superAdminOnly, issueLimiter, quotations.paymentLink);

// Issuance is a privileged platform action.
router.post('/:id/invoice', protect, superAdminOnly, issueLimiter, controller.issueInvoice);
router.post('/:id/korapay-link', protect, superAdminOnly, issueLimiter, controller.generateKorapayLink);
router.post('/:id/korapay-verify', protect, superAdminOnly, verifyLimiter, controller.verifyKorapayPayment);

// The invoice page and its settlement are customer-facing, gated by token.
router.get('/:id/invoice', controller.getInvoice);
router.post('/:id/pay-verify', verifyLimiter, controller.verifyPayment);

module.exports = router;
