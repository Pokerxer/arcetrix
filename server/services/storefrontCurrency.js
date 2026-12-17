'use strict';
// Currency rules for the tenant-website (storefront) API.
//
// Each listing is quoted and charged in its own currency (owner decision 2026-12-09):
// a USD-priced watch is charged USD through Paystack, never converted. One order has
// one currency. Item prices are never converted; the only conversion is the NGN
// delivery-zone fee and free-delivery threshold into the order currency, using the
// tenant's own exchange rates. No rate → that order cannot be quoted (400).
const { ValidationError } = require('../utils/errors');
const { resolveConversion } = require('./exchangeRates.helpers');

// Currencies Paystack charges; all use ×100 minor units. Anything else is unpriced.
const PAYSTACK_CURRENCIES = ['NGN', 'USD', 'GHS', 'ZAR', 'KES'];
const SHIPPING_CURRENCY = 'NGN';
const chargeable = code => PAYSTACK_CURRENCIES.includes(code);
const toMinor = amount => Math.round(amount * 100);

/** The single currency of a cart's lines, or a 400 when lines disagree. */
function orderCurrency(currencies) {
  const distinct = [...new Set(currencies)];
  if (distinct.length > 1) {
    throw new ValidationError(`Cart mixes currencies (${distinct.join(', ')}); check out each currency separately`);
  }
  return distinct[0];
}

/** Units of `currency` per 1 NGN from the tenant's active rates, or null. */
async function loadShippingRate(tenant, currency) {
  if (currency === SHIPPING_CURRENCY) return 1;
  const ExchangeRate = require('../models/ExchangeRate');
  const rows = await ExchangeRate.find({
    tenant: tenant._id, isActive: true, effectiveDate: { $lte: new Date() },
  }, 'fromCurrency toCurrency rate -_id').sort({ effectiveDate: -1 }).lean();
  const rate = resolveConversion(rows, SHIPPING_CURRENCY, currency);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

module.exports = { PAYSTACK_CURRENCIES, SHIPPING_CURRENCY, chargeable, toMinor, orderCurrency, loadShippingRate };
