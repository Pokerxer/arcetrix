'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mapsScript } = require('../controllers/places.controller');

test('map script proxy reports a Google upstream failure as an HTTP error', async t => {
  const previous = process.env.GOOGLE_MAPS_API_KEY;
  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
  t.after(() => {
    if (previous === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = previous;
  });
  t.mock.method(global, 'fetch', async () => new Response('upstream error', { status: 503 }));

  const res = {
    statusCode: 200,
    set() {},
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; return this; },
  };
  await mapsScript({ query: { callback: '__mapsInitCallback', libraries: 'marker' } }, res);
  assert.equal(res.statusCode, 502);
  assert.equal(res.body, '// Failed to load Google Maps script');
});
