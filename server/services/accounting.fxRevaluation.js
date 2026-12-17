'use strict';
// FX gains and losses on currency bank accounts (owner decision 2026-12-09).
// USD website receipts are booked into 1110 Bank (USD) in NGN at each order's rate
// (accounting.orderFx.js), so the account's NGN balance drifts from the real USD held.
// Revaluation: the accountant gives the real foreign balance from the bank statement on
// a date; it is valued at the tenant's own rate for that date and the gap to the booked
// balance posts to 4200 Foreign Exchange Gain or 6800 Foreign Exchange Loss. Running it
// again for the same balance finds no gap and posts nothing.
const mongoose = require('mongoose');
const { round2 } = require('./accounting.helpers');
const { ValidationError } = require('../utils/errors');
const { CURRENCY_BANK, rateOn, noRate, ensureAccount } = require('./accounting.orderFx');

const FX_GAIN = { code: '4200', name: 'Foreign Exchange Gain', type: 'income' };
const FX_LOSS = { code: '6800', name: 'Foreign Exchange Loss', type: 'expense' };
const money = n => Number(n).toLocaleString('en-US');

/** Journal lines that move the bank's booked base balance to foreignBalance × rate. */
function revaluationLines({ bankCode, bookedBase, foreignBalance, rate }) {
  const difference = round2(round2(foreignBalance * rate) - bookedBase);
  if (difference > 0) return [{ account: bankCode, debit: difference, credit: 0 }, { account: FX_GAIN.code, debit: 0, credit: difference }];
  if (difference < 0) return [{ account: FX_LOSS.code, debit: -difference, credit: 0 }, { account: bankCode, debit: 0, credit: -difference }];
  return [];
}

async function bookedBalance(tenantId, code, asOf) {
  const [row] = await require('../models/JournalEntry').aggregate([
    { $match: { tenant: new mongoose.Types.ObjectId(String(tenantId)), status: 'posted', date: { $lte: asOf } } },
    { $unwind: '$lines' },
    { $match: { 'lines.account': code } },
    { $group: { _id: null, balance: { $sum: { $subtract: ['$lines.debit', '$lines.credit'] } } } },
  ]);
  return round2(row?.balance || 0);
}

async function revalueCurrencyBank({ tenantId, currency, foreignBalance, date, userId }) {
  const code = String(currency || '').toUpperCase();
  const baseCurrency = await require('../plugins/tenantCurrencyDefault').tenantCurrency(tenantId) || 'NGN';
  const bankCode = CURRENCY_BANK[code];
  if (!bankCode || code === baseCurrency) throw new ValidationError(`Revaluation is for ${Object.keys(CURRENCY_BANK).join(', ')} bank accounts`);
  const balance = Number(foreignBalance);
  if (foreignBalance === '' || foreignBalance == null || !Number.isFinite(balance) || balance < 0) throw new ValidationError('foreignBalance must be the account balance in ' + code + ', zero or more');
  const asOf = date ? new Date(date) : new Date();
  if (Number.isNaN(asOf.getTime()) || asOf.getTime() > Date.now() + 86400000) throw new ValidationError('date must be a valid date, not in the future');

  const Account = require('../models/Account');
  if (!await Account.findOne({ tenant: tenantId, code: bankCode }).lean()) {
    throw new ValidationError(`Account ${bankCode} Bank (${code}) does not exist yet: it is created by the first paid ${code} website order`);
  }
  const rate = await rateOn(tenantId, code, baseCurrency, asOf);
  if (!rate) throw new ValidationError(noRate(code, baseCurrency, asOf));

  const bookedBefore = await bookedBalance(tenantId, bankCode, asOf);
  const lines = revaluationLines({ bankCode, bookedBase: bookedBefore, foreignBalance: round2(balance), rate });
  const revaluedTo = round2(balance * rate);
  let entryId = null;
  if (lines.length) {
    const target = lines[0].account === bankCode ? FX_GAIN : FX_LOSS;
    try { await ensureAccount(tenantId, target.code, target.name, target.type); }
    catch (err) { throw new ValidationError(err.message); }
    const entry = await require('./journalEntry.service').postJournalEntry({
      tenantId, date: asOf, lines, source: 'fx_revaluation', refDocType: 'FxRevaluation', entryType: 'manual', postedBy: userId,
      memo: `FX revaluation ${bankCode} Bank (${code}): ${code} ${money(round2(balance))} @ ${money(rate)} ${baseCurrency} = ${money(revaluedTo)} (booked ${money(bookedBefore)})`,
    });
    entryId = entry?._id ?? null;
  }
  return { currency: code, baseCurrency, bankAccount: bankCode, foreignBalance: round2(balance), rate, asOf,
    bookedBefore, revaluedTo, difference: round2(revaluedTo - bookedBefore), entryId };
}

module.exports = { revaluationLines, revalueCurrencyBank, FX_GAIN, FX_LOSS };
