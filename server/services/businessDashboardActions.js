'use strict';

const Quote = require('../models/WhatsAppQuotation');
const BusinessRequest = require('../models/BusinessRequest');

async function dashboardActions(organization, now = new Date()) {
  const [result] = await Quote.aggregate([
    { $match: { 'business.organization': organization, $or: [
      { 'business.status': 'sent', 'business.validUntil': { $gt: now } },
      { 'business.status': { $in: ['accepted', 'awaiting_payment', 'partially_paid'] } },
    ] } },
    { $project: {
      kind: { $cond: [{ $eq: ['$business.status', 'sent'] }, 'quotes', 'payments'] },
      request: '$business.request', validUntil: '$business.validUntil', createdAt: 1,
      amount: { $round: [{ $subtract: ['$total', { $sum: '$business.receipts.amount' }] }, 2] },
    } },
    { $lookup: {
      from: BusinessRequest.collection.name, localField: 'request', foreignField: '_id',
      let: { quoteId: '$_id', kind: '$kind' },
      pipeline: [
        { $match: { organization, $or: [
          { status: { $in: ['quotation_sent', 'customer_reviewing'] }, $expr: { $and: [{ $eq: ['$$kind', 'quotes'] }, { $eq: ['$currentQuote', '$$quoteId'] }] } },
          { status: { $in: ['quotation_accepted', 'awaiting_payment', 'partially_paid'] }, $expr: { $and: [{ $eq: ['$$kind', 'payments'] }, { $eq: ['$acceptedQuote', '$$quoteId'] }] } },
        ] } },
        { $project: { title: 1, _id: 0 } },
      ], as: 'record',
    } },
    { $unwind: '$record' },
    { $match: { $or: [{ kind: 'quotes' }, { amount: { $gt: 0 } }] } },
    { $facet: {
      counts: [{ $group: { _id: '$kind', total: { $sum: 1 } } }],
      quotes: [{ $match: { kind: 'quotes' } }, { $sort: { validUntil: 1, _id: 1 } }, { $limit: 3 }],
      payments: [{ $match: { kind: 'payments' } }, { $sort: { createdAt: 1, _id: 1 } }, { $limit: 3 }],
    } },
  ]);

  return Object.fromEntries(['quotes', 'payments'].map(kind => [kind, {
    total: result?.counts.find(row => row._id === kind)?.total ?? 0,
    items: (result?.[kind] ?? []).map(row => ({
      quote: row._id, request: row.request, title: row.record.title, amount: row.amount,
      ...(kind === 'quotes' && { validUntil: row.validUntil }),
    })),
  }]));
}

module.exports = { dashboardActions };
