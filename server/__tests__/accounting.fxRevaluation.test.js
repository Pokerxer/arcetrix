'use strict';
// FX gains/losses (owner decision 2026-12-09): the accountant enters the real balance of
// a currency bank account (e.g. USD in 1110) on a date; it is valued at the tenant's rate
// for that date and the gap to the booked NGN balance posts to 4200 FX gain / 6800 FX loss.
const test = require('node:test');
const assert = require('node:assert/strict');
const ExchangeRate = require('../models/ExchangeRate');
const JournalEntry = require('../models/JournalEntry');
const Account = require('../models/Account');
const journal = require('../services/journalEntry.service');
const { revaluationLines, revalueCurrencyBank } = require('../services/accounting.fxRevaluation');

const tenant = 'a'.repeat(24);
const date = new Date('2026-12-08T23:00:00Z');

test('a higher value posts a gain to 4200', () => {
  assert.deepEqual(revaluationLines({ bankCode: '1110', bookedBase: 2576000, foreignBalance: 1610, rate: 1650 }), [
    { account: '1110', debit: 80500, credit: 0 },
    { account: '4200', debit: 0, credit: 80500 },
  ]);
});

test('a lower value posts a loss to 6800', () => {
  assert.deepEqual(revaluationLines({ bankCode: '1110', bookedBase: 2576000, foreignBalance: 1600, rate: 1550 }), [
    { account: '6800', debit: 96000, credit: 0 },
    { account: '1110', debit: 0, credit: 96000 },
  ]);
});

test('no difference posts nothing', () => {
  assert.deepEqual(revaluationLines({ bankCode: '1110', bookedBase: 2576000, foreignBalance: 1610, rate: 1600 }), []);
});

function mocks(t, { rows, booked, accounts = { '1110': { name: 'Bank (USD)' } } }) {
  const posted = [], created = [], aggregates = [];
  t.mock.method(ExchangeRate, 'find', () => { const q = { sort: () => q, lean: async () => rows }; return q; });
  t.mock.method(JournalEntry, 'aggregate', async (pipeline) => { aggregates.push(pipeline); return booked == null ? [] : [{ balance: booked }]; });
  t.mock.method(Account, 'findOne', (filter) => ({ lean: async () => accounts[filter.code] || null }));
  t.mock.method(Account, 'updateOne', async (filter, update) => { created.push(update.$setOnInsert); });
  t.mock.method(journal, 'postJournalEntry', async (entry) => { posted.push(entry); return { _id: 'je1' }; });
  return { posted, created, aggregates };
}

test('revaluing USD 1,610 at 1,650 posts the gain and reports the figures', async t => {
  const m = mocks(t, { rows: [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1650, effectiveDate: date }], booked: 2576000 });
  const result = await revalueCurrencyBank({ tenantId: tenant, currency: 'USD', foreignBalance: 1610, date, userId: 'u1' });
  assert.deepEqual({ ...result, asOf: undefined }, { currency: 'USD', baseCurrency: 'NGN', bankAccount: '1110', foreignBalance: 1610,
    rate: 1650, bookedBefore: 2576000, revaluedTo: 2656500, difference: 80500, entryId: 'je1', asOf: undefined });
  const match = m.aggregates[0][0].$match;
  assert.equal(String(match.tenant), tenant);
  assert.deepEqual(match.date, { $lte: date });
  assert.equal(m.posted[0].source, 'fx_revaluation');
  assert.equal(m.posted[0].postedBy, 'u1');
  assert.match(m.posted[0].memo, /USD 1,610 @ 1,650/);
  assert.deepEqual(m.created.map(a => a.code), ['4200']);
});

test('a second run on the same balance posts nothing', async t => {
  const m = mocks(t, { rows: [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1650, effectiveDate: date }], booked: 2656500 });
  const result = await revalueCurrencyBank({ tenantId: tenant, currency: 'USD', foreignBalance: 1610, date });
  assert.equal(result.difference, 0);
  assert.equal(result.entryId, null);
  assert.equal(m.posted.length, 0);
});

test('no rate on the date is refused, never guessed', async t => {
  mocks(t, { rows: [], booked: 2576000 });
  await assert.rejects(revalueCurrencyBank({ tenantId: tenant, currency: 'USD', foreignBalance: 1610, date }),
    e => e.statusCode === 400 && /No USD→NGN exchange rate on 2026-12-08/.test(e.message));
});

test('a currency with no bank account yet is refused', async t => {
  mocks(t, { rows: [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1650, effectiveDate: date }], booked: 0, accounts: {} });
  await assert.rejects(revalueCurrencyBank({ tenantId: tenant, currency: 'USD', foreignBalance: 10, date }),
    e => e.statusCode === 400 && /1110/.test(e.message));
});

test('bad input is refused', async t => {
  mocks(t, { rows: [], booked: 0 });
  for (const input of [{ currency: 'NGN', foreignBalance: 1 }, { currency: 'EUR', foreignBalance: 1 },
    { currency: 'USD', foreignBalance: -1 }, { currency: 'USD', foreignBalance: 'x' },
    { currency: 'USD', foreignBalance: 1, date: new Date(Date.now() + 86400000 * 2) }]) {
    await assert.rejects(revalueCurrencyBank({ tenantId: tenant, date, ...input }), e => e.statusCode === 400, JSON.stringify(input));
  }
});

test('the revaluation endpoint sits behind the accounting guards', () => {
  const router = require('../routes/accounting.routes');
  const layer = router.stack.find(l => l.route && l.route.path === '/fx-revaluations');
  assert.ok(layer && layer.route.methods.post, 'POST /fx-revaluations is registered');
  const guards = router.stack.indexOf(layer);
  assert.ok(router.stack.slice(0, guards).filter(l => !l.route).length >= 5, 'protect, tenant, own-tenant, role and plan guards run first');
});
