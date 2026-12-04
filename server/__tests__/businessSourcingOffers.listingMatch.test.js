'use strict';
// Business sourcing is staff-driven, like the WhatsApp order builder: an active
// tenant listing is sourceable even when its storefront publication flag is
// off. Regression for 2026-11-30: Wyn City's active-but-unpublished Monin syrup
// listings produced an empty vendor list, so product/vendor selection could
// never fill quantity, pack size or price.
//
// Run: node --test __tests__/businessSourcingOffers.listingMatch.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const SubProduct = require('../models/SubProduct');
const { whatsappListingMatch } = require('../constants/whatsappCatalogue');
const { loadMarketplaceOffers } = require('../services/businessSourcingOffers');

function captureFilter(t) {
  const calls = [];
  const original = SubProduct.find;
  SubProduct.find = filter => {
    calls.push(filter);
    const chain = { select: () => chain, sort: () => chain, populate: () => chain, lean: async () => [] };
    return chain;
  };
  t.after(() => { SubProduct.find = original; });
  return calls;
}

test('sourcing offers active listings whether or not they are published to the storefront', async t => {
  const calls = captureFilter(t);
  await loadMarketplaceOffers(['6ac609125a9646ade2907f95']);
  assert.equal(calls.length, 1);
  const filter = calls[0];
  assert.equal(filter.isPublished, undefined, 'an active listing must not require isPublished');
  assert.deepEqual(filter.$or, whatsappListingMatch().$or);
  assert.deepEqual(filter.currency, { $in: ['NGN', null] });
});

test('source verification keeps the same listing rule and source restriction', async t => {
  const calls = captureFilter(t);
  await loadMarketplaceOffers(['6ac609125a9646ade2907f95'], ['6ac609135a9646ade2907f9c']);
  assert.deepEqual(calls[0].$or, whatsappListingMatch().$or);
  assert.deepEqual(calls[0]._id, { $in: ['6ac609135a9646ade2907f9c'] });
});
