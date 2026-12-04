'use strict';
const { createHmac, timingSafeEqual } = require('node:crypto');
const { AppError, ConflictError, ValidationError } = require('../utils/errors');

// OPay Cashier and signed status queries use different credentials.
function credentials() {
  const { OPAY_MERCHANT_ID: merchantId, OPAY_PUBLIC_KEY: publicKey, OPAY_PRIVATE_KEY: privateKey } = process.env;
  return merchantId && publicKey && privateKey ? { merchantId, publicKey, privateKey } : null;
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port) return url;
  } catch {}
  return null;
}

const enabled = () => Boolean(credentials() && httpsUrl(process.env.OPAY_CALLBACK_URL));
const unavailable = () => new AppError('OPay is unavailable right now. Try again shortly.', 503, true);
const minor = amount => Math.round(Number(amount) * 100);

async function request(action, payload) {
  const config = credentials();
  if (!config) throw unavailable();
  const domain = process.env.OPAY_MODE === 'live' ? 'liveapi' : 'testapi';
  const body = JSON.stringify(payload);
  const authorization = action === 'create' ? config.publicKey
    : createHmac('sha512', config.privateKey).update(body).digest('hex');
  let response, result;
  try {
    response = await fetch(`https://${domain}.opaycheckout.com/api/v1/international/cashier/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', MerchantId: config.merchantId, Authorization: `Bearer ${authorization}` },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    result = await response.json();
  } catch {
    throw unavailable();
  }
  if (!response.ok || result?.code !== '00000' || !result.data) throw unavailable();
  return result.data;
}

async function createCharge(amount, email, metadata, { reference, callbackUrl }) {
  const total = minor(amount);
  if (!Number.isSafeInteger(total) || total <= 0) throw new ValidationError('Invalid OPay amount');
  const returnUrl = new URL(callbackUrl);
  returnUrl.searchParams.set('reference', reference);
  const data = await request('create', {
    country: 'NG', reference, amount: { total, currency: 'NGN' },
    returnUrl: returnUrl.href, cancelUrl: returnUrl.href, callbackUrl: process.env.OPAY_CALLBACK_URL,
    customerVisitSource: 'BROWSER',
    product: { name: 'DrinksHarbour order', description: 'DrinksHarbour marketplace checkout' },
    userInfo: { userEmail: email, userName: metadata.customerName, userMobile: metadata.customerPhone },
  });
  const cashier = httpsUrl(data.cashierUrl);
  if (!cashier?.hostname.endsWith('.opaycheckout.com') || typeof data.orderNo !== 'string' || !data.orderNo ||
      data.reference !== reference || data.amount?.total !== total || data.amount?.currency !== 'NGN') {
    throw new ConflictError('OPay checkout details do not match the payment request');
  }
  return { reference, orderNo: data.orderNo, authorizationUrl: cashier.href };
}

async function verifyCharge(claim) {
  // Keep the flat payload alphabetically ordered for the signature.
  const data = await request('status', { country: 'NG', reference: claim.reference });
  if (data.reference !== claim.reference || typeof data.orderNo !== 'string' || !data.orderNo ||
      (claim.initialization?.orderNo && claim.initialization.orderNo !== data.orderNo) ||
      data.amount?.currency !== claim.currency || data.amount?.total !== minor(claim.amount)) {
    throw new ConflictError('OPay payment does not match checkout');
  }
  if (data.status !== 'SUCCESS' || data.isVoided === true) {
    const retryCheckout = ['FAIL', 'CLOSE'].includes(data.status) || data.isVoided === true;
    return { success: false, retryCheckout, gatewayStatus: data.status, message: retryCheckout
      ? 'This OPay payment has closed. Return to checkout to try again.'
      : 'OPay has not confirmed this payment yet. Check the payment again shortly.' };
  }
  return { success: true, data: { reference: data.reference, transactionId: data.orderNo,
    amount: data.amount.total / 100, currency: data.amount.currency, paymentMethod: 'opay' } };
}

function validCallback({ payload, sha512 } = {}, privateKey = process.env.OPAY_PRIVATE_KEY) {
  if (!privateKey || !payload || typeof sha512 !== 'string' || !/^[a-f0-9]{128}$/i.test(sha512)) return false;
  const { amount, currency, reference, refunded, status, timestamp, token, transactionId } = payload;
  if (typeof refunded !== 'boolean' ||
      ![amount, currency, reference, status, timestamp, token ?? '', transactionId].every(value => typeof value === 'string')) return false;
  const signed = `{Amount:"${amount}",Currency:"${currency}",Reference:"${reference}",Refunded:${refunded ? 't' : 'f'},Status:"${status}",Timestamp:"${timestamp}",Token:"${token ?? ''}",TransactionID:"${transactionId}"}`;
  return timingSafeEqual(createHmac('sha3-512', privateKey).update(signed).digest(), Buffer.from(sha512, 'hex'));
}

module.exports = { enabled, createCharge, verifyCharge, validCallback };
