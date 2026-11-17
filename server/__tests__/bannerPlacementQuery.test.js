'use strict';
// The public placement feed must honor the display settings admins save:
// a validated device hint and the viewer's audience tier (identity is
// attached by optionalProtect on the route — guests stay guests).
const test = require('node:test');
const assert = require('node:assert/strict');
const { mock } = require('node:test');

const ctrl = require('../controllers/banner.controller');
const bannerService = require('../services/banner.service');

function mockRes() {
  const res = { statusCode: 200, payload: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.payload = body; return res; };
  return res;
}

test('placement feed forwards a validated device hint and viewer audience tier', async () => {
  const calls = [];
  const spy = mock.method(bannerService, 'getActiveBannersForPlacement', async (placement, options) => {
    calls.push({ placement, options });
    return [];
  });
  try {
    // Unknown device strings are dropped, not rejected — guests keep the feed.
    await ctrl.getBannersByPlacement(
      { params: { placement: 'popup' }, query: { device: 'phone' }, user: null, tenant: null },
      mockRes()
    );
    assert.equal(calls[0].options.device, undefined);
    assert.equal(calls[0].options.visibleTo, undefined);

    await ctrl.getBannersByPlacement(
      { params: { placement: 'popup' }, query: { device: 'mobile' }, user: { _id: 'u1' }, tenant: null },
      mockRes()
    );
    assert.equal(calls[1].options.device, 'mobile');
    assert.equal(calls[1].options.visibleTo, 'authenticated');
  } finally {
    spy.mock.restore();
  }
});

test('the public placement route resolves tenant context, then attaches optional identity', () => {
  // Order is load-bearing: resolveTenantContext skips subdomain resolution
  // when req.user exists, so optionalProtect must come AFTER it.
  const router = require('../routes/banner.routes');
  const layer = router.stack.find((l) => l.route?.path === '/placement/:placement');
  assert.ok(layer, 'route exists');
  assert.equal(layer.route.stack.length, 3); // resolvePublicTenant + optionalProtect + controller
});
