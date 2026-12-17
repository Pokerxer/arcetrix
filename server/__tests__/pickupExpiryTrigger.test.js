'use strict';
// GET /api/pickup/internal/expiry — serverless trigger for the expiry sweep.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');

const SECRET = 'x'.repeat(40);

async function call(env, headers = {}) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  for (const k of Object.keys(env)) if (env[k] === undefined) delete process.env[k];
  const job = require('../jobs/pickupExpiry.job');
  const realTick = job.tickPickupExpiry;
  let ran = 0;
  job.tickPickupExpiry = async () => (process.env.PICKUP_FEATURE_ENABLED === 'true' ? (ran++, { expired: 0 }) : { skipped: 'flag_off' });
  delete require.cache[require.resolve('../routes/pickupCustomer.routes')];
  const app = express();
  app.use('/api/pickup', require('../routes/pickupCustomer.routes'));
  const server = http.createServer(app).listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/pickup/internal/expiry`, { headers });
    return { status: res.status, body: await res.json(), ran };
  } finally {
    server.close();
    job.tickPickupExpiry = realTick;
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
}

test('flag off → 404 even with the right secret', async () => {
  const r = await call({ PICKUP_FEATURE_ENABLED: undefined, CRON_SECRET: SECRET }, { authorization: `Bearer ${SECRET}` });
  assert.equal(r.status, 404);
  assert.equal(r.ran, 0);
});

test('no / short / wrong secret → 404 and nothing runs', async () => {
  for (const [env, auth] of [
    [{ CRON_SECRET: undefined }, `Bearer ${SECRET}`],
    [{ CRON_SECRET: 'short' }, 'Bearer short'],
    [{ CRON_SECRET: SECRET }, `Bearer ${'y'.repeat(40)}`],
    [{ CRON_SECRET: SECRET }, undefined],
  ]) {
    const r = await call({ PICKUP_FEATURE_ENABLED: 'true', ...env }, auth ? { authorization: auth } : {});
    assert.equal(r.status, 404);
    assert.equal(r.ran, 0);
  }
});

test('flag on + correct secret → runs the sweep once', async () => {
  const r = await call({ PICKUP_FEATURE_ENABLED: 'true', CRON_SECRET: SECRET }, { authorization: `Bearer ${SECRET}` });
  assert.equal(r.status, 200);
  assert.equal(r.body.success, true);
  assert.equal(r.ran, 1);
});
