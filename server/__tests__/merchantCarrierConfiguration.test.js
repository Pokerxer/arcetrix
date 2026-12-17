'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const MerchantOrder = require('../models/MerchantOrder');
const Booking = require('../models/MerchantCarrierBooking');
const Quote = require('../models/MerchantCarrierQuote');
const Review = require('../models/MerchantCarrierReview');
const Shipment = require('../models/MerchantShipmentAllocation');
const Budget = require('../models/MerchantDispatchBudget');
const Warehouse = require('../models/Warehouse');

const carrierFlag = 'MERCHANT_EXTERNAL_CARRIER_ENABLED';
const account = 'CONFIGURATION_TEST';
const accountKey = `SHIPBUBBLE_ACCOUNT_${account}`;
const credential = 'sb_sandbox_fixture';
const actor = { _id: '507f1f77bcf86cd799439011', tenant: '507f1f77bcf86cd799439012', role: 'tenant_owner' };
const child = { _id: 'child', tenant: actor.tenant, location: 'warehouse' };
const review = { _id: 'review', account, status: 'reviewed', validUntil: new Date(Date.now() + 60_000) };

const query = result => ({ session() { return this; }, sort() { return this; }, lean: async () => result });

function mockProcessConfig(t) {
  const original = [process.env[carrierFlag], process.env[accountKey]];
  t.after(() => {
    [carrierFlag, accountKey].forEach((key, i) => {
      if (original[i] === undefined) delete process.env[key];
      else process.env[key] = original[i];
    });
  });
  process.env[carrierFlag] = 'true';
  delete process.env[accountKey];
  t.mock.method(globalThis, 'fetch', () => assert.fail('Provider HTTP must stay unused'));
}

test('missing credentials block new reservations and preserve exact booking replay', async t => {
  mockProcessConfig(t);
  const quote = { allocationId: 'allocation', review: review._id, account, scopeHash: 'original', expiresAt: review.validUntil };
  t.mock.method(Quote, 'findOne', () => query(quote));
  let priorBooking = null;
  t.mock.method(Booking, 'findById', () => query(priorBooking));
  t.mock.method(Review, 'findOne', () => query(review));
  const scope = require('../services/deliveryProviders/external/scope');
  t.mock.method(scope, 'load', async () => ({ child, scopeHash: quote.scopeHash }));
  const session = { withTransaction: async work => work(), endSession: async () => {} };
  t.mock.method(mongoose, 'startSession', async () => session);
  const lockOrigin = t.mock.method(Warehouse, 'updateOne', () => assert.fail('Origin must stay untouched'));
  const findBudget = t.mock.method(Budget, 'findById', () => assert.fail('Shipping budget must stay untouched'));
  const createBooking = t.mock.method(Booking, 'create', () => assert.fail('Booking must not be reserved'));

  const { bookCarrier } = require('../services/deliveryProviders/external/bookings');
  const input = {
    quoteId: 'quote', courierId: 'courier', serviceCode: 'regular', idempotencyKey: 'book',
  };
  await assert.rejects(bookCarrier(child._id, input, actor), { statusCode: 409, message: /credential unavailable/ });

  priorBooking = {
    _id: 'original-booking', tenant: actor.tenant, allocationId: quote.allocationId, state: 'booked',
    rate: { amountMinor: 5000, displayMinor: 5000 },
    fingerprint: scope.hash([child._id, input.quoteId, input.courierId, input.serviceCode, input.idempotencyKey]),
  };
  assert.equal((await bookCarrier(child._id, input, actor))._id, priorBooking._id);
  for (const operation of [lockOrigin, findBudget, createBooking, globalThis.fetch]) {
    assert.equal(operation.mock.callCount(), 0);
  }
});

test('carrier options require a usable original account credential alongside the flag and review', async t => {
  mockProcessConfig(t);
  t.mock.method(MerchantOrder, 'findOne', () => query(child));
  t.mock.method(Review, 'findOne', () => query(review));
  t.mock.method(Shipment, 'find', () => query([{ _id: 'allocation', lines: [] }]));
  t.mock.method(Booking, 'find', () => query([]));
  const { getOptions } = require('../services/deliveryProviders/external');

  assert.equal((await getOptions(child._id, actor)).ready, false);
  process.env[accountKey] = 'malformed';
  assert.equal((await getOptions(child._id, actor)).ready, false);
  process.env[accountKey] = credential;
  const options = await getOptions(child._id, actor);
  assert.equal(options.ready, true);
  assert.equal(options.review.status, 'reviewed');
  assert.equal(JSON.stringify(options).includes(credential), false);
  assert.equal(Object.hasOwn(options.review, 'account'), false);
  process.env[carrierFlag] = 'false';
  assert.equal((await getOptions(child._id, actor)).ready, false);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});
