'use strict';
// Is a pickup payment provider configured? (D6) Used by the branch "enable"
// check so a branch can never go live without a payment path (06 C7-05).
// Part 2's paymentProvider.js adapter should keep this rule or replace it.
//  - PICKUP_PAYMENT_PROVIDER=stub      → ready only under NODE_ENV=test
//  - PICKUP_PAYMENT_PROVIDER=paystack  → ready only with a TEST secret key (sk_test_…)
//  - anything else / missing           → not ready
function isPaymentProviderConfigured(env = process.env) {
  const provider = env.PICKUP_PAYMENT_PROVIDER;
  if (provider === 'stub') return env.NODE_ENV === 'test';
  if (provider === 'paystack') return typeof env.PAYSTACK_SECRET_KEY === 'string' && env.PAYSTACK_SECRET_KEY.startsWith('sk_test_');
  return false;
}

module.exports = { isPaymentProviderConfigured };
