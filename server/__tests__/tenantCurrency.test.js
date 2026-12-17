'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { CURRENCY_CODES, isSupportedCurrency, currencySymbol, isBaseCurrency, baseCurrencyIn } = require('../constants/currencies');
const tenantCurrencyDefault = require('../plugins/tenantCurrencyDefault');

test('supported list covers the old enum plus African currencies', () => {
  for (const c of ['NGN', 'USD', 'EUR', 'GBP', 'GHS', 'KES', 'ZAR', 'XOF']) assert.ok(CURRENCY_CODES.includes(c), c);
  assert.equal(isSupportedCurrency('ghs'), true);
  assert.equal(isSupportedCurrency('XYZ'), false);
  assert.equal(currencySymbol('GHS'), 'GH₵');
});

test('base currency: empty and legacy NGN always count, foreign codes do not', () => {
  assert.equal(isBaseCurrency(undefined, 'GHS'), true);
  assert.equal(isBaseCurrency('NGN', 'GHS'), true);
  assert.equal(isBaseCurrency('ghs', 'GHS'), true);
  assert.equal(isBaseCurrency('USD', 'GHS'), false);
  assert.equal(isBaseCurrency('USD'), false);
  assert.deepEqual(baseCurrencyIn('GHS'), { $in: ['NGN', 'GHS', null] });
  assert.deepEqual(baseCurrencyIn(), { $in: ['NGN', null] });
});

test('tenant currency lookup never blocks without a live connection', async () => {
  assert.equal(await tenantCurrencyDefault.tenantCurrency('507f1f77bcf86cd799439011'), 'NGN');
  assert.equal(await tenantCurrencyDefault.tenantCurrency(null), null);
});

test('controller rejects an unsupported currency before any write', async () => {
  const controller = require('../controllers/tenantCurrency.controller');
  let status; let body;
  const res = { status(s) { status = s; return this; }, json(b) { body = b; return this; } };
  await controller.update({ body: { currency: 'XYZ' }, user: { tenant: '507f1f77bcf86cd799439011' } }, res);
  assert.equal(status, 400);
  assert.equal(body.success, false);
});
