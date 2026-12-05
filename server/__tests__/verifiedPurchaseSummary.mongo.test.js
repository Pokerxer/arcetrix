// Verified-purchase rating summary (audit item 11 leftover).
//
// The PDP trust strip shows "N verified-purchase reviews · X★". The star figure
// must be the verified-only average, not the product's overall average — so
// `getProductReviews` derives `verifiedPurchaseSummary` from the same approved
// -review aggregation it already runs (sum+count per rating, verified-only),
// never from client input, and never exposes internal sums.
//
// Behavioral, not static: creates/moderates/deletes real Review docs against
// the disposable venuePhase0 replica, then reads the summary back through the
// service — including the delete/moderation "recompute" paths (a fresh
// aggregation on every read, so a removed review can zero the summary).
//
// Run:
//   DRINKSHARBOUR_VENUE_TEST_MONGO_URI='mongodb://127.0.0.1:29127/drinks_venue_test_global?replicaSet=venuePhase0' \
//     node --test __tests__/verifiedPurchaseSummary.mongo.test.js

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const { connectVenueMongo } = require('./helpers/venueMongo');
const Review = require('../models/Review');
require('../models/User'); // the review list populates `user`
const productService = require('../services/product.service');

const readVerifiedSummary = async (productId) => {
  const result = await productService.getProductReviews(productId, { verified: 'true' }, { page: 1, limit: 10 });
  return result;
};

test('verifiedPurchaseSummary counts and averages only approved verified purchases', async (t) => {
  await connectVenueMongo(t, 'verifiedSummary');
  const productId = new mongoose.Types.ObjectId();
  const user = new mongoose.Types.ObjectId();

  await Review.insertMany([
    { user, product: productId, rating: 5, comment: 'Excellent verified bottle', isVerifiedPurchase: true, status: 'approved' },
    { user: new mongoose.Types.ObjectId(), product: productId, rating: 4, comment: 'Great verified four', isVerifiedPurchase: true, status: 'approved' },
    // Unverified and unmoderated reviews must stay out of the verified summary.
    { user: new mongoose.Types.ObjectId(), product: productId, rating: 2, comment: 'Unverified two star', isVerifiedPurchase: false, status: 'approved' },
    { user: new mongoose.Types.ObjectId(), product: productId, rating: 1, comment: 'Pending verified one', isVerifiedPurchase: true, status: 'pending' },
  ]);

  const result = await readVerifiedSummary(String(productId));

  // Verified-only: 5★ + 4★ → average 4.5, count 2.
  assert.equal(result.verifiedPurchaseSummary.totalReviews, 2);
  assert.equal(result.verifiedPurchaseSummary.averageRating, 4.5);
  assert.deepEqual(result.verifiedPurchaseSummary.distribution, { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });

  // The overall summary still includes every approved review (3.7 from 3).
  const all = await productService.getProductReviews(String(productId), {}, { page: 1, limit: 10 });
  assert.equal(all.summary.totalReviews, 3);
  assert.equal(all.summary.averageRating, 3.7);

  // Public shape only — no internal sums or document data.
  assert.deepEqual(
    Object.keys(result.verifiedPurchaseSummary).sort(),
    ['averageRating', 'distribution', 'totalReviews'],
  );

  // The verified filter also scopes the listed reviews and pagination total.
  assert.equal(result.pagination.total, 2);
  assert.equal(result.reviews.length, 2);
});

test('verifiedPurchaseSummary recomputes after a verified review is deleted or hidden', async (t) => {
  await connectVenueMongo(t, 'verifiedSummaryRecompute');
  const productId = new mongoose.Types.ObjectId();

  const first = await Review.create({
    user: new mongoose.Types.ObjectId(), product: productId, rating: 5,
    comment: 'First verified five', isVerifiedPurchase: true, status: 'approved',
  });
  const second = await Review.create({
    user: new mongoose.Types.ObjectId(), product: productId, rating: 3,
    comment: 'Second verified three', isVerifiedPurchase: true, status: 'approved',
  });

  let result = await readVerifiedSummary(String(productId));
  assert.equal(result.verifiedPurchaseSummary.totalReviews, 2);
  assert.equal(result.verifiedPurchaseSummary.averageRating, 4);

  // Delete → the next read aggregates fresh: only the 3★ verified remains.
  await first.deleteOne();
  result = await readVerifiedSummary(String(productId));
  assert.equal(result.verifiedPurchaseSummary.totalReviews, 1);
  assert.equal(result.verifiedPurchaseSummary.averageRating, 3);

  // Moderating the last verified review to hidden zeroes the summary — an
  // empty aggregate must reset it, not persist a stale figure.
  second.status = 'hidden';
  await second.save();
  result = await readVerifiedSummary(String(productId));
  assert.equal(result.verifiedPurchaseSummary.totalReviews, 0);
  assert.equal(result.verifiedPurchaseSummary.averageRating, 0);
  assert.deepEqual(result.verifiedPurchaseSummary.distribution, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
});
