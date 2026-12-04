'use strict';

const { Types } = require('mongoose');
const { findTier } = require('./businessAccountTier');

async function verifiedPurchases(accountId, currency = 'NGN') {
  const Order = require('../models/Order');
  const BusinessRequest = require('../models/BusinessRequest');
  const organization = accountId == null ? null : new Types.ObjectId(accountId);
  const [result] = await Order.aggregate([
    {
      $match: {
        businessOrganization: organization ?? { $type: 'objectId' },
        originChannel: 'business',
        currency,
        paymentStatus: { $in: ['paid', 'partially_refunded'] },
        'businessPaymentReceipts.0': { $exists: true },
        status: { $nin: ['cancelled', 'refunded'] },
        isVoided: { $ne: true },
      },
    },
    {
      $lookup: {
        from: BusinessRequest.collection.name,
        localField: 'businessRequest',
        foreignField: '_id',
        let: { orderOrganization: '$businessOrganization' },
        pipeline: [
          { $match: { status: 'completed', $expr: { $eq: ['$organization', '$$orderOrganization'] } } },
          { $project: { _id: 1 } },
        ],
        as: 'completedRequest',
      },
    },
    { $match: { 'completedRequest.0': { $exists: true } } },
    {
      $project: {
        netAmount: {
          $max: [
            0,
            {
              $subtract: [
                { $min: ['$totalAmount', { $sum: '$businessPaymentReceipts.amount' }] },
                { $max: [{ $sum: '$refunds.totalRefunded' }, { $ifNull: ['$refundDetails.amount', 0] }] },
              ],
            },
          ],
        },
      },
    },
    { $group: { _id: null, completedOrders: { $sum: 1 }, netCompletedSpend: { $sum: '$netAmount' } } },
  ]);
  return {
    currency,
    completedOrders: result?.completedOrders ?? 0,
    netCompletedSpend: Math.round((result?.netCompletedSpend ?? 0) * 100) / 100,
  };
}

async function membershipEligibility(accountId, tierCode) {
  const [purchases, tier] = await Promise.all([verifiedPurchases(accountId), findTier(tierCode)]);
  const minimumCompletedSpend = tier?.minimumCompletedSpend ?? null;
  return {
    ...purchases,
    minimumCompletedSpend,
    meetsSpendThreshold: minimumCompletedSpend === null ? null : purchases.netCompletedSpend >= minimumCompletedSpend,
  };
}

module.exports = { verifiedPurchases, membershipEligibility };
