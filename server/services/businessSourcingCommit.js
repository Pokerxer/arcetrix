'use strict';

const BusinessRequest = require('../models/BusinessRequest');
const { ConflictError } = require('../utils/errors');
const { withSessionRetry } = require('../utils/mongoSession');

function commitSourcing(request, line) {
  // Quotation issuance writes this same request revision inside its own
  // transaction. The quote can only snapshot the last committed sourcing plan.
  return withSessionRetry(() => BusinessRequest.db.transaction(async session => {
    const result = await BusinessRequest.updateOne({
      _id: request._id,
      organization: request.organization,
      status: request.status,
      revision: request.revision,
      acceptedQuote: null,
    }, { $inc: { revision: 1 } }, { session });
    if (!result.modifiedCount) throw new ConflictError('The request changed. Reload before updating sourcing.');
    return line.save({ session });
  }));
}

module.exports = { commitSourcing };
