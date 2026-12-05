'use strict';
const opay = require('../services/opayCashier');
const { checkoutActor } = require('../services/marketplaceCheckoutActor');
const { authorize, publicReceipt } = require('../services/marketplacePaymentReads');
const { allowedOrigins } = require('../config/cors');
const { frontendBaseUrl } = require('../utils/frontendUrl');
const asyncHandler = require('../utils/asyncHandler');
const { successResponse } = require('../utils/response');

const availability = (req, res) => res.json({ enabled: opay.enabled() });

const initialize = asyncHandler(async (req, res) => {
  if (!opay.enabled()) return res.status(503).json({ success: false, message: 'OPay checkout is unavailable.' });
  const { amount, email, metadata, checkout } = req.body;
  if (typeof amount !== 'number' || !Number.isSafeInteger(Math.round(amount * 100)) || amount <= 0 ||
      typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'A valid amount and email are required.' });
  }
  // Verify the checkout total against server-priced items BEFORE the charge
  // is created — the gateway receipt must equal the total the order write
  // will resolve, and this is the last point where a mismatch costs nothing.
  if (checkout) {
    await require('../services/checkoutAmountGuard').verifyCheckoutAmount({
      ...checkout, amount, user: req.user || null, req,
    });
  }
  const origin = req.get('Origin');
  const configuredOrigin = new URL(frontendBaseUrl()).origin;
  if (origin && origin !== configuredOrigin && !allowedOrigins.includes(origin)) {
    return res.status(400).json({ success: false, message: 'OPay checkout is unavailable on this storefront.' });
  }
  const actor = checkoutActor(req, 'opay');
  const callbackUrl = new URL('/payment/verify', origin || configuredOrigin);
  callbackUrl.searchParams.set('provider', 'opay');
  const data = await require('../services/marketplacePaymentTrust').initialize('opay', actor, amount, 'NGN', email, {
    customerName: typeof metadata?.customerName === 'string' ? metadata.customerName : undefined,
    customerPhone: typeof metadata?.customerPhone === 'string' ? metadata.customerPhone : undefined,
  }, req.get('Idempotency-Key'), { callbackUrl: callbackUrl.href });
  return successResponse(res, data, 'OPay checkout initialized');
});

const verify = asyncHandler(async (req, res) => {
  const claim = await authorize('opay', req.params.reference, checkoutActor(req, 'opay'));
  const result = claim.state === 'allocated' ? { success: true, data: claim.receipt } : await opay.verifyCharge(claim);
  if (!result.success) {
    const { message, retryCheckout } = result;
    return res.status(409).json({ success: false, message, retryCheckout });
  }
  return successResponse(res, publicReceipt(result.data), 'Payment verified successfully');
});

const webhook = asyncHandler(async (req, res) => {
  if (!process.env.OPAY_PRIVATE_KEY) return res.sendStatus(503);
  if (!opay.validCallback(req.body ?? {})) return res.sendStatus(401);
  const { reference, refunded, status } = req.body.payload;
  if (req.body.type === 'transaction-status' && status === 'SUCCESS' && !refunded) {
    await require('../services/marketplaceWebhook').settle('opay', reference);
  }
  return res.sendStatus(200);
});

module.exports = { availability, initialize, verify, webhook };
