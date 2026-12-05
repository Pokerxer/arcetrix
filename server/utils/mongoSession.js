'use strict';

// A dropped-and-reconnected MongoDB connection can leave a session bound to
// the dead client while model collections resolve to the new one — the driver
// rejects with "ClientSession must be from the same MongoClient". Sessions are
// created inside `run`, so one retry rebuilds them on the live client. The
// failed attempt never wrote (the driver rejects the first operation before
// the transaction starts), so the retry cannot double-apply anything.

const sameClientError = error => /same MongoClient/i.test(error?.message || '');

// A FAILED reconnect leaves a permanent mismatch the retry alone cannot fix:
// mongoose assigns `connection.client = new MongoClient()` before `connect()`
// resolves. If that connect fails and the old client then recovers, the
// connection reads "connected" again with every collection still on the old
// client (`connection.db.client`) while `startSession()` uses the dead new one
// — and `mongoose.connect()` short-circuits on "connected", so nothing heals
// it. Sessions must come from the client the collections use.
function alignSessionClient(connection) {
  const live = connection?.db?.client;
  if (!live || connection.client === live) return false;
  console.warn('MongoDB session client realigned with the collection client after a failed reconnect');
  connection.client = live;
  return true;
}

async function withSessionRetry(run, connection = require('mongoose').connection) {
  alignSessionClient(connection);
  try {
    return await run();
  } catch (error) {
    if (!sameClientError(error)) throw error;
    alignSessionClient(connection);
    return run();
  }
}

module.exports = { withSessionRetry, sameClientError, alignSessionClient };
