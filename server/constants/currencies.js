'use strict';
/**
 * Currencies a tenant may run Arcetrix Core in (Tenant.defaultCurrency).
 * Mirror of client/apps/admin/src/lib/currency.ts — keep the two in step.
 *
 * The tenant currency is the tenant's BASE currency: amounts are stored in it,
 * never converted. Marketplace/payment-gateway models (Merchant*, Venue*,
 * GiftCard, ErmPayment) stay NGN-only on purpose — Kora/Paystack settle NGN.
 */
const CURRENCIES = [
  { code: 'NGN', symbol: '₦' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'CHF', symbol: 'CHF' },
  { code: 'GHS', symbol: 'GH₵' },
  { code: 'KES', symbol: 'KSh' },
  { code: 'ZAR', symbol: 'R' },
  { code: 'XOF', symbol: 'CFA' },
  { code: 'XAF', symbol: 'FCFA' },
  { code: 'EGP', symbol: 'E£' },
  { code: 'MAD', symbol: 'MAD' },
  { code: 'RWF', symbol: 'FRw' },
  { code: 'UGX', symbol: 'USh' },
  { code: 'TZS', symbol: 'TSh' },
  { code: 'CAD', symbol: 'CA$' },
  { code: 'AUD', symbol: 'A$' },
  { code: 'AED', symbol: 'AED' },
  { code: 'INR', symbol: '₹' },
  { code: 'CNY', symbol: '¥' },
  { code: 'JPY', symbol: '¥' },
];

const CURRENCY_CODES = CURRENCIES.map((c) => c.code);
const DEFAULT_CURRENCY = 'NGN';

const isSupportedCurrency = (code) =>
  typeof code === 'string' && CURRENCY_CODES.includes(code.toUpperCase());

const currencySymbol = (code) =>
  (CURRENCIES.find((c) => c.code === String(code || '').toUpperCase()) || {}).symbol ||
  String(code || DEFAULT_CURRENCY).toUpperCase();

/**
 * Is `code` the tenant's base currency? Empty and legacy 'NGN' stamps always
 * count: a currency switch relabels and never converts, so records stamped NGN
 * (the old schema default, and POS Orders still) are base amounts.
 */
const isBaseCurrency = (code, tenantCode) => {
  if (!code) return true;
  const upper = String(code).toUpperCase();
  return upper === DEFAULT_CURRENCY || upper === String(tenantCode || DEFAULT_CURRENCY).toUpperCase();
};

/** Mongo match for "in the tenant's base currency" (replaces `{ $in: ['NGN', null] }`). */
const baseCurrencyIn = (tenantCode) => ({
  $in: [...new Set([DEFAULT_CURRENCY, String(tenantCode || DEFAULT_CURRENCY).toUpperCase()]), null],
});

module.exports = {
  CURRENCIES, CURRENCY_CODES, DEFAULT_CURRENCY, isSupportedCurrency, currencySymbol, isBaseCurrency, baseCurrencyIn,
};
