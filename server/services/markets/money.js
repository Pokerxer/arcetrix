'use strict';
// Exact money: { amount: <integer minor units>, currency: <ISO 4217> }. No FX here.
const { marketError } = require('./errors');

const SUPPORTED = new Set(Intl.supportedValuesOf('currency'));

function assertCurrency(currency) {
  if (typeof currency !== 'string' || !SUPPORTED.has(currency))
    throw marketError('MONEY_CURRENCY_INVALID', `Unsupported currency: ${currency}`);
  return currency;
}

function minorUnits(currency) {
  assertCurrency(currency);
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
}

function money(amount, currency) {
  assertCurrency(currency);
  if (!Number.isSafeInteger(amount))
    throw marketError('MONEY_AMOUNT_INVALID', 'Money amount must be an integer number of minor units');
  return Object.freeze({ amount, currency });
}

/** "12.50" + "GBP" -> { amount: 1250, currency: "GBP" }. Rejects excess precision instead of rounding. */
function fromDecimal(value, currency) {
  const digits = minorUnits(currency);
  const text = typeof value === 'number' ? String(value) : value;
  const match = typeof text === 'string' && /^(-)?(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!match) throw marketError('MONEY_AMOUNT_INVALID', `Not a decimal amount: ${value}`);
  const [, sign, whole, frac = ''] = match;
  if (frac.length > digits)
    throw marketError('MONEY_PRECISION', `${currency} allows ${digits} decimal places`);
  const amount = Number(whole + frac.padEnd(digits, '0')) * (sign ? -1 : 1);
  return money(amount, currency);
}

function sameCurrency(a, b) {
  if (a.currency !== b.currency)
    throw marketError('MONEY_CURRENCY_MISMATCH', `Cannot combine ${a.currency} and ${b.currency}`);
}
function add(a, b) { sameCurrency(a, b); return money(a.amount + b.amount, a.currency); }
function subtract(a, b) { sameCurrency(a, b); return money(a.amount - b.amount, a.currency); }
function compare(a, b) { sameCurrency(a, b); return Math.sign(a.amount - b.amount); }
function sum(list, currency) { return list.reduce((acc, m) => add(acc, m), money(0, currency)); }

// Integer half-up division for non-negative numerators.
function divRound(n, d) { return Math.floor((2 * n + d) / (2 * d)); }

/** VAT contained in a tax-inclusive gross price (rate in basis points). */
function taxFromGross(gross, rateBp) {
  if (gross.amount < 0) throw marketError('MONEY_AMOUNT_INVALID', 'Negative gross');
  return money(divRound(gross.amount * rateBp, 10000 + rateBp), gross.currency);
}
/** VAT added on top of a tax-exclusive net price. */
function taxOnNet(net, rateBp) {
  if (net.amount < 0) throw marketError('MONEY_AMOUNT_INVALID', 'Negative net');
  return money(divRound(net.amount * rateBp, 10000), net.currency);
}

function format(m, locale) {
  const digits = minorUnits(m.currency);
  return new Intl.NumberFormat(locale, { style: 'currency', currency: m.currency })
    .format(m.amount / 10 ** digits);
}

module.exports = { money, fromDecimal, minorUnits, add, subtract, compare, sum, taxFromGross, taxOnNet, format };
