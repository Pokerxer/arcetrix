'use strict';
// Multi-currency storefront: each listing is quoted and charged in its own currency.
const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const mongoose = require('mongoose');
const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const ExchangeRate = require('../models/ExchangeRate');
const Checkout = require('../models/IntegrationCheckout');
const Order = require('../models/Order');
const { listingPrice, publicProduct, paymentMatches } = require('../services/storefrontPricing');
const { quoteCart, shippingQuote } = require('../services/storefrontCart.service');
const { orderCurrency } = require('../services/storefrontCurrency');
const gateway = require('../services/storefrontGateway');
const settlement = require('../services/storefrontSettlement');

const tenant = { _id: 'a'.repeat(24), revenueModel: 'commission', commissionPercentage: 10 };
const ngnId = 'b'.repeat(24), usdId = 'e'.repeat(24), ngnSize = 'c'.repeat(24), usdSize = 'f'.repeat(24);
const watch = (spId, currency) => ({ _id: spId, tenant: tenant._id, currency, availableStock: 5, costPrice: 1,
  sellWithoutSizeVariants: false, product: { _id: 'd'.repeat(24), name: `Watch ${currency}`, isAlcoholic: false } });
const size = (sizeId, spId, currency, price) => ({ _id: sizeId, tenant: tenant._id, subproduct: spId, currency,
  sellingPrice: price, costPrice: price / 2, availableStock: 3, maxOrderQuantity: 3 });
const products = [watch(ngnId, 'NGN'), watch(usdId, 'USD')];
const sizes = [size(ngnSize, ngnId, 'NGN', 1400000), size(usdSize, usdId, 'USD', 1600)];
const usdLine = { subProductId: usdId, sizeId: usdSize, quantity: 1 };
const ngnLine = { subProductId: ngnId, sizeId: ngnSize, quantity: 1 };
const delivery = { shippingMethod: 'standard', shipping: { state: 'Lagos', lga: 'Ikeja', address: '1 Road', city: 'Ikeja' } };
const rates = rows => ({ sort() { return this; }, lean: async () => rows });
function catalogue(t) {
  t.mock.method(SubProduct, 'aggregate', () => ({ session() { return this; }, exec: async () => products }));
  t.mock.method(Size, 'find', () => ({ select() { return this; }, session() { return this; }, lean: async () => sizes }));
}

test('a USD price is served in USD, never converted', () => {
  assert.deepEqual(listingPrice(products[1], sizes[1]), { price: 1600, currency: 'USD' });
  assert.deepEqual(listingPrice({ baseSellingPrice: 5000 }), { price: 5000, currency: 'NGN' }); // legacy rows
  assert.throws(() => listingPrice(products[1], { sellingPrice: 10, currency: 'EUR' }), /EUR/); // Paystack cannot charge
});

test('offers and variants carry their currency; offer price is the lowest within it', () => {
  const offer = publicProduct(products[1], [sizes[1], { ...sizes[1], _id: 'x', sellingPrice: 1500 }]);
  assert.equal(offer.currency, 'USD');
  assert.equal(offer.sellingPrice, 1500);
  assert.deepEqual(offer.variants.map(v => v.currency), ['USD', 'USD']);
  assert.equal(offer.availability, true);
  // A cheaper NGN number on a USD listing never becomes the "from" price.
  const mixed = publicProduct(products[1], [sizes[1], { ...sizes[1], _id: 'n', currency: 'NGN', sellingPrice: 900 }]);
  assert.equal(mixed.currency, 'USD');
  assert.equal(mixed.sellingPrice, 1600);
  // Unchargeable currencies stay unpriced.
  const eur = publicProduct({ ...products[1], currency: 'EUR' }, [{ ...sizes[1], currency: 'EUR' }]);
  assert.deepEqual([eur.sellingPrice, eur.variants.length, eur.availability], [null, 0, false]);
});

test('one currency per order: a mixed cart is a 400', async t => {
  catalogue(t);
  assert.throws(() => orderCurrency(['USD', 'NGN']), e => e.statusCode === 400);
  await assert.rejects(quoteCart(tenant, { items: [usdLine, ngnLine], shippingMethod: 'pickup' }),
    e => e.statusCode === 400 && /mixes currencies/.test(e.message));
});

test('a USD cart is quoted in USD with the item price unchanged', async t => {
  catalogue(t);
  const quote = await quoteCart(tenant, { items: [usdLine], shippingMethod: 'pickup' });
  assert.deepEqual([quote.currency, quote.subtotal, quote.total, quote.items[0].unitPrice], ['USD', 1600, 1600, 1600]);
  assert.equal(quote.shipping.currency, 'USD');
});

test('the NGN delivery fee and threshold convert into the order currency', async t => {
  t.mock.method(ExchangeRate, 'find', () => rates([{ fromCurrency: 'USD', toCurrency: 'NGN', rate: 1600 }]));
  const ngn = await shippingQuote(delivery, 1600 * 1600, {});
  const usd = await shippingQuote(delivery, 1600, { _id: tenant._id }, 'USD');
  assert.equal(usd.currency, 'USD');
  assert.equal(usd.fee, Math.round(ngn.fee / 1600 * 100) / 100);
  assert.equal(usd.freeThreshold, Math.round(ngn.freeThreshold / 1600 * 100) / 100);
  assert.equal(usd.isFree, ngn.isFree);
});

test('no exchange rate means the order cannot be quoted (400), never a guessed rate', async t => {
  t.mock.method(ExchangeRate, 'find', () => rates([]));
  await assert.rejects(shippingQuote(delivery, 1600, { _id: tenant._id }, 'USD'), e => e.statusCode === 400 && /rate/i.test(e.message));
  // Pickup has no fee to convert, so it needs no rate.
  assert.equal((await shippingQuote({ shippingMethod: 'pickup' }, 1600, { _id: tenant._id }, 'USD')).fee, 0);
});

test('Paystack is initialised in the checkout currency and minor units', async t => {
  process.env.PAYSTACK_SECRET_KEY = 'test-only';
  t.mock.method(axios, 'post', async (url, body) => {
    assert.deepEqual([body.amount, body.currency], [160000, 'USD']);
    return { data: { status: true, data: { authorization_url: 'https://checkout.paystack.com/x', reference: body.reference } } };
  });
  await gateway.initialize({ reference: 'ref', amountKobo: 160000, currency: 'USD', email: 'x@example.com', returnUrl: 'https://shop.example.com' });
});

test('a payment only settles in the checkout currency', () => {
  const usd = { reference: 'ref', amountKobo: 160000, currency: 'USD' };
  const paid = { reference: 'ref', currency: 'USD', amount: 1600, status: 'success' };
  assert.equal(paymentMatches(usd, paid), true);
  assert.equal(paymentMatches(usd, { ...paid, currency: 'NGN' }), false);
  // Rows created before multi-currency have no currency field: they are NGN.
  assert.equal(paymentMatches({ reference: 'ref', amountKobo: 160000 }, paid), false);
  assert.equal(paymentMatches({ reference: 'ref', amountKobo: 160000 }, { ...paid, currency: 'NGN' }), true);
});

test('settlement records the paid currency on the order', async t => {
  const row = { _id: 'a'.repeat(64), order: 'b'.repeat(24), tenant: tenant._id, reference: 'ref', amountKobo: 160000, currency: 'USD', state: 'ready' };
  const query = value => ({ select() { return this; }, session() { return this; }, lean: async () => value });
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Checkout, 'findOne', () => query(row));
  t.mock.method(Order, 'findOne', () => query({ _id: row.order, status: 'pending', paymentStatus: 'pending', currency: 'USD', items: [] }));
  t.mock.method(Checkout, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(require('../services/accounting.orders'), 'captureOrderAccounting', async () => {});
  let write;
  t.mock.method(Order, 'updateOne', async (filter, update) => { write = update.$set; return { modifiedCount: 1 }; });
  await settlement.settlePayment('ref', { reference: 'ref', status: 'success', amount: 1600, currency: 'USD', transactionId: '1' });
  assert.equal(write.paymentDetails.currency, 'USD');
});

test('checkout rows and orders accept the Paystack currencies', () => {
  assert.equal(new Checkout({ currency: 'USD' }).currency, 'USD');
  assert.equal(new Checkout({}).currency, 'NGN');
  assert.ok(new Checkout({ currency: 'EUR' }).validateSync()?.errors.currency);
  for (const currency of ['USD', 'GHS', 'ZAR', 'KES']) assert.equal(new Order({ currency }).validateSync()?.errors.currency, undefined);
});
