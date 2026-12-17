'use strict';
// Website orders charged in a currency other than the tenant's base (e.g. a USD watch)
// post to the base-currency ledger at the tenant's own ExchangeRate effective on the
// paid date (owner decision 2026-12-09; tasks in watch-store
// tasks/multi-currency-accounting.md). The rate used is stored on the order
// (`accountingFx`) so a re-run never re-prices with a later rate. No rate → the order
// stays needs_review; a rate is never guessed.
const { round2 } = require('./accounting.helpers');
const { resolveConversion } = require('./exchangeRates.helpers');

async function orderFx(order, baseCurrency) {
  const currency = String(order.currency).toUpperCase();
  const stored = order.accountingFx;
  if (stored && stored.rate > 0 && stored.currency === currency && stored.baseCurrency === baseCurrency) return stored;
  const asOf = new Date(order.paidAt || order.placedAt || order.createdAt || Date.now());
  const rate = await rateOn(order.tenant, currency, baseCurrency, asOf);
  if (!rate) throw new Error(noRate(currency, baseCurrency, asOf));
  return { currency, baseCurrency, rate, asOf, source: 'tenant_exchange_rate' };
}

/** The tenant's rate from → to in force on `asOf` (newest row first), or null. */
async function rateOn(tenantId, from, to, asOf) {
  const rows = await require('../models/ExchangeRate').find({
    tenant: tenantId, isActive: true, effectiveDate: { $lte: asOf },
  }, 'fromCurrency toCurrency rate effectiveDate -_id').sort({ effectiveDate: -1 }).lean();
  const rate = resolveConversion(rows, from, to);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}
const noRate = (from, to, asOf) =>
  `No ${from}→${to} exchange rate on ${asOf.toISOString().slice(0, 10)}; add one in Accounting → Exchange rates`;

/** Create a tenant account on first use; refuse if the code already means something else. */
async function ensureAccount(tenantId, code, name, type) {
  const Account = require('../models/Account');
  const existing = await Account.findOne({ tenant: tenantId, code }).lean();
  if (existing && existing.name !== name) throw new Error(`Account ${code} is already "${existing.name}"; it is needed for ${name}`);
  if (!existing) {
    await Account.updateOne({ tenant: tenantId, code },
      { $setOnInsert: { tenant: tenantId, code, name, type, isSystem: true } }, { upsert: true });
  }
  return code;
}

/** Each line × rate, rounded per line; a rounding cent goes to the largest credit. */
function convertEntries(entries, rate) {
  return entries.map(entry => {
    const lines = entry.lines.map(l => ({ ...l, debit: round2(l.debit * rate), credit: round2(l.credit * rate) }));
    const diff = round2(lines.reduce((sum, l) => sum + l.debit - l.credit, 0));
    if (diff) {
      const largest = lines.reduce((a, l) => (l.credit > a.credit ? l : a));
      largest.credit = round2(largest.credit + diff);
    }
    return { ...entry, lines };
  });
}

// Paystack settles these currencies into a separate bank account of the same currency
// (owner, 2026-12-09: USD goes to a USD account), so the receipt is debited there, not
// to 1100. Balances are booked in the base currency at the order rate; the real USD
// balance can differ by FX movement, which is not tracked yet.
const CURRENCY_BANK = { USD: '1110', GHS: '1120', ZAR: '1130', KES: '1140' };
const BANK = '1100';

/** The tenant's bank account for `currency`, created on first use (only for that tenant). */
async function ensureCurrencyBank(tenantId, currency) {
  const code = CURRENCY_BANK[currency];
  if (!code) throw new Error(`No ${currency} bank account is set up for website receipts`);
  return ensureAccount(tenantId, code, `Bank (${currency})`, 'asset');
}

/** Move the receipt (bank debit) of each entry to the currency's own bank account. */
function toCurrencyBank(entries, code) {
  return entries.map(entry => ({ ...entry,
    lines: entry.lines.map(l => (l.account === BANK && l.debit > 0 ? { ...l, account: code } : l)) }));
}

const fxMemo = (order, fx) => fx
  ? ` (${fx.currency} ${Number(order.totalAmount).toLocaleString('en-US')} @ ${Number(fx.rate).toLocaleString('en-US')} ${fx.baseCurrency})`
  : '';

module.exports = { orderFx, convertEntries, fxMemo, ensureCurrencyBank, toCurrencyBank, CURRENCY_BANK, rateOn, noRate, ensureAccount };
