// The feed and the storefront must agree on which products exist. Two copies
// of a visibility rule drift; this pins them to one.
//
// `status: 'approved'` is only HALF the storefront rule — isPublished is the
// other half, and omitting it is how unpublished drinks have leaked before.

const test   = require('node:test');
const assert = require('node:assert');

const { buildCatalogueVisibilityQuery } = require('../services/product.service');
const { feedVisibilityFilter, resolveFeedSiteUrl } = require('../controllers/merchantFeed.controller');

test('the feed uses the storefront visibility filter verbatim', () => {
  assert.deepEqual(feedVisibilityFilter(), buildCatalogueVisibilityQuery());
});

test('the visibility filter is more than a status check', () => {
  const filter = buildCatalogueVisibilityQuery();
  const keys = Object.keys(filter);
  assert.ok(keys.length > 1, `visibility filter has only ${keys.join(', ')} — status alone is half the rule`);
  assert.equal(filter.status, 'approved');
  assert.equal(filter.isPublished, true);
});

test('the feed never publishes unpublished or unapproved products', () => {
  const filter = feedVisibilityFilter();
  assert.equal(filter.isPublished, true, 'feed would leak unpublished products');
  assert.equal(filter.status, 'approved', 'feed would leak unapproved products');
});

// FRONTEND_URL is unset in the production backend. A defaulted or localhost
// origin would publish 600+ unreachable links to Google, so the feed must
// refuse to serve rather than guess.
test('a missing site origin yields null, not a guessed default', () => {
  assert.equal(resolveFeedSiteUrl({}), null);
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: '' }), null);
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: '   ' }), null);
});

test('a localhost origin is rejected', () => {
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: 'http://localhost:3002' }), null);
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: 'http://127.0.0.1:3002' }), null);
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: 'http://mymac.local' }), null);
});

test('a malformed origin is rejected rather than concatenated', () => {
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: 'drinksharbour.com' }), null);
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: 'not a url' }), null);
});

test('a public origin is accepted and its trailing slash trimmed', () => {
  assert.equal(resolveFeedSiteUrl({ FRONTEND_URL: 'https://drinksharbour.com/' }), 'https://drinksharbour.com');
  assert.equal(resolveFeedSiteUrl({ FEED_SITE_URL: 'https://www.drinksharbour.com' }), 'https://www.drinksharbour.com');
});

test('FEED_SITE_URL takes precedence over FRONTEND_URL', () => {
  assert.equal(
    resolveFeedSiteUrl({ FEED_SITE_URL: 'https://shop.drinksharbour.com', FRONTEND_URL: 'http://localhost:3002' }),
    'https://shop.drinksharbour.com',
  );
});
