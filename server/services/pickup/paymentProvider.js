'use strict';
// Pickup payment adapter (D6). Payment always goes to the DrinksHarbour
// platform account. Providers:
//   stub     — tests only (NODE_ENV=test). Outcomes are injected via stub.set().
//   paystack — existing services/payment.service.js, TEST secret key only;
//              a live key (sk_live_) is refused until the owner approves.
// Unconfigured → PickupError 503 PAYMENT_PROVIDER_NOT_CONFIGURED.
// verify() → { status:'success'|'failed'|'pending'|'unknown', amountMinor, currency, reference, metadata, feeMinor|null }
const { PickupError } = require('./errors');
const { isPaymentProviderConfigured } = require('./providerReadiness');

// Paystack transaction statuses → our verify status. ONLY failed/reversed are
// final failures; abandoned/ongoing/pending/processing/queued may still turn
// into a success, so they stay 'pending' (security review H1).
function mapGatewayStatus(raw) {
  if (raw === 'success') return 'success';
  if (raw === 'failed' || raw === 'reversed') return 'failed';
  return 'pending';
}

const stubState = new Map(); // reference → verify result
const stub = {
  name: 'stub',
  async initialize({ reference, amountMinor }) {
    if (!stubState.has(reference)) stubState.set(reference, { status: 'pending', amountMinor, currency: 'NGN', reference, metadata: {} });
    return { checkoutUrl: `https://stub.pay.local/checkout/${reference}` };
  },
  async verify(reference) {
    const r = stubState.get(reference);
    if (!r) return { status: 'unknown', reference };
    if (r.throws) throw new Error('stub verify unavailable');
    const status = r.gatewayStatus ? mapGatewayStatus(r.gatewayStatus) : r.status;
    return { feeMinor: null, metadata: {}, ...r, status, gatewayStatus: r.gatewayStatus || r.status };
  },
  /** Test hook: set what the "gateway" reports for a reference. */
  set(reference, result) { stubState.set(reference, { reference, currency: 'NGN', ...result }); },
  reset() { stubState.clear(); },
};

const paystack = {
  name: 'paystack',
  async initialize({ reference, amountMinor, email, metadata }) {
    const svc = require('../payment.service');
    const result = await svc.createPaystackTransaction(amountMinor / 100, email, metadata, { reference });
    return { checkoutUrl: result.authorizationUrl };
  },
  async verify(reference) {
    const svc = require('../payment.service');
    const r = await svc.verifyPaystackTransaction(reference, { includeFailureIdentity: true });
    const d = r.data || {};
    const status = r.success ? 'success' : mapGatewayStatus(r.providerStatus);
    return { status, gatewayStatus: r.providerStatus || null, reference: d.reference || reference, amountMinor: d.amountMinor ?? null, currency: d.currency ?? null, metadata: d.metadata || {}, feeMinor: null };
  },
};

function getProvider(env = process.env) {
  if (!isPaymentProviderConfigured(env)) {
    throw new PickupError(503, 'PAYMENT_PROVIDER_NOT_CONFIGURED', 'Pickup payments are not configured.');
  }
  return env.PICKUP_PAYMENT_PROVIDER === 'stub' ? stub : paystack;
}

/** Provider for an existing attempt (by its recorded provider), same safety rules. */
function providerFor(name, env = process.env) {
  const p = getProvider(env);
  if (p.name !== name) throw new PickupError(503, 'PAYMENT_PROVIDER_NOT_CONFIGURED', `Provider ${name} is not the configured pickup provider.`);
  return p;
}

module.exports = { getProvider, providerFor, stub, mapGatewayStatus };
