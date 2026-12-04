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
