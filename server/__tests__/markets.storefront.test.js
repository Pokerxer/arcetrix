const test = require('node:test');
const assert = require('node:assert/strict');
const { storefrontMarkets, resolveStorefrontMarket, marketTenantMatch } = require('../services/markets/storefront');

const OFF = {};
const LOCAL = {
  INTERNATIONAL_MARKETS_ENABLED: 'true',
  INTERNATIONAL_MARKETS_ACTIVE: 'GB-ENG',
  INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW: 'GB-ENG',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/dh_storefront_market_preview?replicaSet=rs0',
};
const ids = (env) => storefrontMarkets(env).map((m) => m.id);

test('flags off lists Nigeria only, English only', () => {
  assert.deepEqual(ids(OFF), ['NG']);
  const [ng] = storefrontMarkets(OFF);
  assert.deepEqual(ng, { id: 'NG', name: 'Nigeria', country: 'NG', currency: 'NGN', defaultLocale: 'en-NG', languages: ['en'], preview: false });
});

test('a draft market is never listed without the local preview', () => {
  assert.deepEqual(ids({ ...LOCAL, INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW: '' }), ['NG']);
});

test('preview lists an allowlisted draft market against a local DB', () => {
  const gb = storefrontMarkets(LOCAL).find((m) => m.id === 'GB-ENG');
  assert.equal(gb.currency, 'GBP');
  assert.equal(gb.preview, true);
  assert.deepEqual(gb.languages, ['en']);
  assert.deepEqual(ids(LOCAL), ['NG', 'GB-ENG']);
});

test('preview is refused against Atlas or a remote host', () => {
  assert.deepEqual(ids({ ...LOCAL, MONGODB_URI: 'mongodb+srv://u:p@cluster0.abc.mongodb.net/db' }), ['NG']);
  assert.deepEqual(ids({ ...LOCAL, MONGODB_URI: 'mongodb://db.example.com:27017/x' }), ['NG']);
  assert.deepEqual(ids({ ...LOCAL, MONGODB_URI: 'mongodb://localhost.evil.com:27017/x' }), ['NG']);
  assert.deepEqual(ids({ ...LOCAL, MONGODB_URI: '' }), ['NG']);
});

test('preview needs the flag and the allowlist too', () => {
  assert.deepEqual(ids({ ...LOCAL, INTERNATIONAL_MARKETS_ACTIVE: '' }), ['NG']);
  assert.deepEqual(ids({ ...LOCAL, INTERNATIONAL_MARKETS_ENABLED: 'false' }), ['NG']);
});

test('market languages are English plus the market locales, within en/it/de', () => {
  const env = { ...LOCAL, INTERNATIONAL_MARKETS_ACTIVE: 'IT-MI,CH-ZH', INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW: 'IT-MI,CH-ZH' };
  const byId = Object.fromEntries(storefrontMarkets(env).map((m) => [m.id, m]));
  assert.deepEqual(byId['IT-MI'].languages, ['en', 'it']);
  assert.equal(byId['IT-MI'].currency, 'EUR');
  assert.ok(byId['CH-ZH'].languages.includes('de'));
  assert.ok(byId['CH-ZH'].languages.every((l) => ['en', 'it', 'de'].includes(l)));
});

test('resolve: only a listed market, otherwise Nigeria', () => {
  assert.equal(resolveStorefrontMarket('GB-ENG', OFF), 'NG');
  assert.equal(resolveStorefrontMarket('gb-eng', LOCAL), 'GB-ENG');
  assert.equal(resolveStorefrontMarket('IT-MI', LOCAL), 'NG');
  assert.equal(resolveStorefrontMarket('XX', LOCAL), 'NG');
  assert.equal(resolveStorefrontMarket(undefined, LOCAL), 'NG');
  assert.equal(resolveStorefrontMarket(['GB-ENG'], LOCAL), 'NG');
});

test('tenant clause: NG keeps unassigned tenants, others match exactly', () => {
  assert.deepEqual(marketTenantMatch('NG'), { 'tenant.marketAssignment.marketId': { $in: [null, 'NG'] } });
  assert.deepEqual(marketTenantMatch(undefined), { 'tenant.marketAssignment.marketId': { $in: [null, 'NG'] } });
  assert.deepEqual(marketTenantMatch('GB-ENG', ''), { 'marketAssignment.marketId': 'GB-ENG' });
});

test('middleware: NG by default with no cache change; listed market is private', () => {
  const middleware = require('../middleware/storefrontMarket.middleware');
  const run = (header, env) => {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    const res = { headers: {}, varied: [], vary(h) { this.varied.push(h); }, set(k, v) { this.headers[k] = v; } };
    const req = { get: (h) => (h.toLowerCase() === 'x-dh-market' ? header : undefined) };
    let called = false;
    try { middleware(req, res, () => { called = true; }); } finally {
      for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
      Object.assign(process.env, saved);
    }
    return { req, res, called };
  };
  const ng = run(undefined, {});
  assert.equal(ng.req.storefrontMarket, 'NG');
  assert.equal(ng.called, true);
  assert.deepEqual(ng.res.headers, {});
  assert.deepEqual(ng.res.varied, ['x-dh-market']);
  const gb = run('GB-ENG', LOCAL);
  assert.equal(gb.req.storefrontMarket, 'GB-ENG');
  assert.equal(gb.res.headers['Cache-Control'], 'private, no-store');
});

test('CORS lets browsers send x-dh-market', () => {
  const { corsOptions } = require('../config/cors');
  assert.ok(corsOptions.allowedHeaders.includes('x-dh-market'));
});
