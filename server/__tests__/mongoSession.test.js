'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { withSessionRetry, sameClientError } = require('../utils/mongoSession');

test('retries once on a stale session client and rebuilds the session', async () => {
  let attempts = 0;
  const recovered = await withSessionRetry(async () => {
    if (++attempts === 1) throw new Error('ClientSession must be from the same MongoClient');
    return 'ok';
  });
  assert.equal(recovered, 'ok');
  assert.equal(attempts, 2);
});

test('unrelated errors are not retried', async () => {
  let attempts = 0;
  await assert.rejects(withSessionRetry(async () => {
    attempts++;
    throw new Error('boom');
  }), /boom/);
  assert.equal(attempts, 1);
});

test('a persistent session mismatch surfaces after one retry', async () => {
  let attempts = 0;
  await assert.rejects(withSessionRetry(async () => {
    attempts++;
    throw new Error('ClientSession must be from the same MongoClient');
  }), /same MongoClient/);
  assert.equal(attempts, 2);
});

test('detection matches the driver wording only', () => {
  assert.equal(sameClientError(new Error('ClientSession must be from the same MongoClient')), true);
  assert.equal(sameClientError(new Error('Boom')), false);
  assert.equal(sameClientError(undefined), false);
});

// Failed reconnect: mongoose assigns connection.client = new MongoClient BEFORE
// connect() resolves. If that connect fails and the OLD client recovers, the
// connection reads "connected" with collections on the old client but
// startSession() on the dead new one — and mongoose.connect() short-circuits,
// so the mismatch is permanent until the client is realigned.
test('realigns connection.client with the client its collections use before each attempt', async () => {
  const { alignSessionClient } = require('../utils/mongoSession');
  const live = { name: 'live' };
  const dead = { name: 'dead' };
  const connection = { client: dead, db: { client: live } };
  assert.equal(alignSessionClient(connection), true);
  assert.equal(connection.client, live);
  assert.equal(alignSessionClient(connection), false);

  connection.client = dead;
  const seen = [];
  await withSessionRetry(async () => { seen.push(connection.client); return 'ok'; }, connection);
  assert.deepEqual(seen, [live]);
});

test('alignment ignores a connection that has no db yet', () => {
  const { alignSessionClient } = require('../utils/mongoSession');
  const connection = { client: { name: 'c' }, db: undefined };
  assert.equal(alignSessionClient(connection), false);
  assert.equal(alignSessionClient(undefined), false);
});
