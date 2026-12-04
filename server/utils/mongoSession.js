'use strict';

// A dropped-and-reconnected MongoDB connection can leave a session bound to
// the dead client while model collections resolve to the new one — the driver
// rejects with "ClientSession must be from the same MongoClient". Sessions are
// created inside `run`, so one retry rebuilds them on the live client. The
// failed attempt never wrote (the driver rejects the first operation before
// the transaction starts), so the retry cannot double-apply anything.

const sameClientError = error => /same MongoClient/i.test(error?.message || '');

async function withSessionRetry(run) {
  try {
    return await run();
  } catch (error) {
    if (sameClientError(error)) return run();
    throw error;
  }
}

module.exports = { withSessionRetry, sameClientError };
