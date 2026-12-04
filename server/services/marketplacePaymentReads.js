'use strict';
const Claim = require('../models/MarketplacePaymentClaim');
const { NotFoundError } = require('../utils/errors');
const { ownsClaim } = require('./marketplaceCheckoutActor');
async function authorize(provider, reference, actor) {
  const row = await Claim.findById(`${provider}:platform:${reference}`).lean();
  if (!ownsClaim(actor, row)) throw new NotFoundError('Payment not found');
  return row;
}
function publicReceipt(data) {
  return Object.fromEntries(['reference', 'transactionId', 'amount', 'currency', 'paidAt', 'channel', 'paymentMethod'].filter(k => data?.[k] !== undefined).map(k => [k, data[k]]));
}
module.exports = { authorize, publicReceipt };
