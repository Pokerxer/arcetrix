// routes/payment.routes.js

const express = require('express');
const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
const paymentController = require('../controllers/payment.controller');
const { protect, optionalProtect } = require('../middleware/auth.middleware');

// Stripe routes
router.post('/stripe/initialize', protect, require('../services/marketContext').handler(paymentController.initializeStripePayment));
router.post('/stripe/confirm', protect, paymentController.confirmStripePayment);

// Korapay routes (active gateway)
router.post('/korapay/initialize', optionalProtect, require('../services/marketContext').handler(paymentController.initializeKorapayPayment));
router.get('/korapay/verify/:reference', optionalProtect, paymentController.verifyKorapayPayment);

// OPay marketplace checkout
const opayCheckout = require('../controllers/opayCheckout.controller');
router.get('/opay/availability', opayCheckout.availability);
router.post('/opay/initialize', optionalProtect, require('../services/marketContext').handler(opayCheckout.initialize));
router.get('/opay/verify/:reference', optionalProtect, opayCheckout.verify);
router.post('/webhooks/opay', opayCheckout.webhook);

// Paystack routes (kept for re-enable — UI currently shows "Coming soon")
router.post('/paystack/initialize', protect, require('../services/marketContext').handler(paymentController.initializePaystackPayment));
router.get('/paystack/verify/:reference', protect, paymentController.verifyPaystackPayment);

// General routes
router.post('/attach-to-order', protect, paymentController.attachPaymentToOrder);
router.get('/status/:orderId', protect, paymentController.getPaymentStatus);
router.post('/refund', protect, paymentController.createRefund);

// Webhooks (must be raw body for signature verification)
router.post(
  '/webhooks/stripe',
  express.raw({ type: 'application/json' }),
  paymentController.handleStripeWebhook
);

router.post(
  '/webhooks/paystack',
  express.json(),
  paymentController.handlePaystackWebhook
);

router.post(
  '/webhooks/korapay',
  express.json(),
  paymentController.handleKorapayWebhook
);

module.exports = router;
