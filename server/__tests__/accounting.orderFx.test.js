'use strict';
// Website orders charged in USD (or another non-base currency) post to the tenant's
// NGN ledger at the tenant's own ExchangeRate effective on the paid date (owner
// decision 2026-12-09). The rate is stored on the order; no rate → needs_review.
const test = require('node:test');
const assert = require('node:assert/strict');
const ExchangeRate = require('../models/ExchangeRate');
const { isBalanced } = require('../services/accounting.helpers');
const { convertEntries } = require('../services/accounting.orderFx');

const tenant = 'a'.repeat(24);
const paidAt = new Date('2026-12-09T10:00:00Z');
function usdOrder(extra = {}) {
  const writes = [];
  let update;
  const order = { _id: 'b'.repeat(24), tenant, source: 'web', salesChannel: 'ICE_WEBSITE', settlementOwner: 'tenant',
    paymentStatus: 'paid', paymentMethod: 'card', currency: 'USD', paidAt, orderNumber: 'W-1',
    totalAmount: 1610, shippingFee: 10,
    items: [{ tenant, quantity: 1, itemSubtotal: 1600, tenantRevenueShare: 1600, platformCommission: 0, vendorPriceAtPurchase: 900 }],
    constructor: { updateOne: async (_q, value) => { update = value.$set; } }, ...extra };
  return { order, writes, get update() { return update; } };
}
function mockLedger(t, writes, existingAccount = null) {
  const Account = require('../models/Account');
  const accounts = [];
  t.mock.method(Account, 'findOne', () => ({ lean: async () => existingAccount }));
  t.mock.method(Account, 'updateOne', async (filter, update, options) => { accounts.push({ filter, update, options }); });
  writes.accounts = accounts;
  t.mock.method(require('../services/chartOfAccounts.service'), 'ensureDefaultCOA', async () => {});
  t.mock.method(require('../services/journalEntry.service'), 'postJournalEntry', async value => { writes.push(value); });
  t.mock.method(console, 'error', () => {});
}
function mockRates(t, rows) {
  const calls = [];
  t.mock.method(ExchangeRate, 'find', (filter) => {
    calls.push(filter);
    const q = { sort: () => q, lean: async () => rows };
    return q;
  });
  return calls;
}

test('a paid USD website order posts in NGN at the tenant rate on the paid date', async t => {
  const run = usdOrder();
  mockLedger(t, run.writes);
  const calls = mockRates(t, [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1600, effectiveDate: new Date('2026-12-01') }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(run.update.accountingStatus, 'posted', run.update.accountingIssue);
  assert.equal(calls[0].tenant, tenant);
  assert.deepEqual(calls[0].effectiveDate, { $lte: paidAt });
  const sale = run.writes.find(w => w.entryType === 'sales_revenue');
  assert.deepEqual(sale.lines, [
    { account: '1110', debit: 2576000, credit: 0 },
    { account: '4000', debit: 0, credit: 2560000 },
    { account: '4100', debit: 0, credit: 16000 },
  ]);
  const cogs = run.writes.find(w => w.entryType === 'cogs');
  assert.equal(cogs.lines[0].debit, 1440000);
  assert.match(sale.memo, /USD 1,?610 @ 1,?600/);
  assert.deepEqual({ ...run.update.accountingFx, asOf: undefined },
    { currency: 'USD', baseCurrency: 'NGN', rate: 1600, asOf: undefined, source: 'tenant_exchange_rate' });
  assert.deepEqual(run.update.accountingFx.asOf, paidAt);
});

test('an inverse NGN→USD row is used the right way round', async t => {
  const run = usdOrder();
  mockLedger(t, run.writes);
  mockRates(t, [{ fromCurrency: 'NGN', toCurrency: 'USD', rate: 0.000625, effectiveDate: new Date('2026-12-01') }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(run.update.accountingFx.rate, 1600);
  assert.equal(run.writes[0].lines[0].debit, 2576000);
});

test('no tenant rate leaves the order in review and posts nothing', async t => {
  const run = usdOrder();
  mockLedger(t, run.writes);
  mockRates(t, []);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(run.writes.length, 0);
  assert.equal(run.update.accountingStatus, 'needs_review');
  assert.match(run.update.accountingIssue, /No USD→NGN exchange rate on 2026-12-09/);
});

test('a stored rate is reused, never re-priced with a later rate', async t => {
  const run = usdOrder({ accountingFx: { currency: 'USD', baseCurrency: 'NGN', rate: 1500, asOf: paidAt, source: 'tenant_exchange_rate' } });
  mockLedger(t, run.writes);
  const calls = mockRates(t, [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1700, effectiveDate: paidAt }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(calls.length, 0);
  assert.equal(run.writes[0].lines[0].debit, 2415000);
});

test('non-website foreign-currency orders still wait for review', async t => {
  const run = usdOrder({ source: 'pos', settlementOwner: undefined });
  mockLedger(t, run.writes);
  mockRates(t, [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1600, effectiveDate: paidAt }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(run.writes.length, 0);
  assert.equal(run.update.accountingStatus, 'needs_review');
  assert.match(run.update.accountingIssue, /Foreign currency/);
});

test('converted entries stay balanced when rounding splits a cent', () => {
  const entries = convertEntries([{ tenantId: tenant, entryType: 'sales_revenue', lines: [
    { account: '1100', debit: 10.01, credit: 0 },
    { account: '4000', debit: 0, credit: 5.005 },
    { account: '4100', debit: 0, credit: 5.005 },
  ] }], 1.5);
  assert.ok(isBalanced(entries[0].lines));
});

test('NGN website orders post unchanged and record no rate', async t => {
  const run = usdOrder({ currency: 'NGN' });
  mockLedger(t, run.writes);
  const calls = mockRates(t, []);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(calls.length, 0);
  assert.equal(run.update.accountingStatus, 'posted');
  assert.equal(run.update.accountingFx, undefined);
  assert.equal(run.writes[0].lines[0].debit, 1610);
});

test('USD receipts go to the tenant USD bank account, created on first use', async t => {
  const run = usdOrder();
  mockLedger(t, run.writes);
  mockRates(t, [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1600, effectiveDate: paidAt }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  const [created] = run.writes.accounts;
  assert.deepEqual(created.filter, { tenant, code: '1110' });
  assert.deepEqual(created.update.$setOnInsert, { tenant, code: '1110', name: 'Bank (USD)', type: 'asset', isSystem: true });
  assert.equal(created.options.upsert, true);
  assert.ok(!run.writes.some(w => w.lines.some(l => l.account === '1100')));
});

test('a tenant account already using code 1110 for something else stops posting', async t => {
  const run = usdOrder();
  mockLedger(t, run.writes, { code: '1110', name: 'Petty cash' });
  mockRates(t, [{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1600, effectiveDate: paidAt }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(run.writes.length, 0);
  assert.equal(run.update.accountingStatus, 'needs_review');
  assert.match(run.update.accountingIssue, /1110/);
});

test('a currency with no bank account code stays in review', async t => {
  const run = usdOrder({ currency: 'EUR' });
  mockLedger(t, run.writes);
  mockRates(t, [{ fromCurrency: 'EUR', toCurrency: 'NGN', rate: 1700, effectiveDate: paidAt }]);
  await require('../services/accounting.orders').captureOrderAccounting(run.order);
  assert.equal(run.writes.length, 0);
  assert.match(run.update.accountingIssue, /EUR bank account/);
});
