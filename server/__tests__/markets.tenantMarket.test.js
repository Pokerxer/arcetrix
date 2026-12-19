const test = require('node:test');
const assert = require('node:assert/strict');
const { marketForTenant, ledgerCurrency, isLedgerCurrency, ermAvailable, registry } = require('../services/markets');
const { isInternationalApplication } = require('../validators/internationalTenantApply');

const ON = { INTERNATIONAL_MARKETS_ENABLED: 'true', INTERNATIONAL_MARKETS_ACTIVE: 'GB-ENG' };
const gbTenant = { marketAssignment: { marketId: 'GB-ENG', version: 1 } };

test('legacy tenants stay NGN; market tenants only with flag + allowlist', () => {
  assert.equal(ledgerCurrency({}, { env: ON }), 'NGN');
  assert.equal(ledgerCurrency({ marketAssignment: { marketId: 'NG', version: 1 } }, { env: ON }), 'NGN');
  assert.equal(ledgerCurrency(gbTenant, { env: {} }), 'NGN', 'flag off');
  assert.equal(ledgerCurrency(gbTenant, { env: { INTERNATIONAL_MARKETS_ENABLED: 'true' } }), 'NGN', 'not allowlisted');
  assert.equal(ledgerCurrency(gbTenant, { env: ON }), 'GBP');
  assert.equal(marketForTenant({ marketAssignment: { marketId: 'IT-MI', version: 1 } }, { env: ON }), null);
});

test('ERM allowlist never makes a draft market live for the marketplace', () => {
  const gb = registry.get('GB-ENG');
  assert.equal(ermAvailable(gb, ON), true);
  assert.equal(registry.isLive(gb, ON), false, 'marketplace still needs an active, verified market file');
});

test('isLedgerCurrency: flag off answers without touching the DB', async () => {
  // No DB connection in this test: a read would hang/throw, so passing proves no read happened.
  assert.equal(await isLedgerCurrency('000000000000000000000000', 'NGN', { env: {} }), true);
  assert.equal(await isLedgerCurrency('000000000000000000000000', undefined, { env: {} }), true);
  assert.equal(await isLedgerCurrency('000000000000000000000000', 'GBP', { env: {} }), false);
});

test('only a non-NG market id routes to the international signup', () => {
  assert.equal(isInternationalApplication({ body: {} }), false);
  assert.equal(isInternationalApplication({ body: { market: 'NG' } }), false);
  assert.equal(isInternationalApplication({ body: { market: ' ng ' } }), false);
  assert.equal(isInternationalApplication({ body: { market: 'GB-ENG' } }), true);
  assert.equal(isInternationalApplication({ body: { market: 42 } }), false);
});

test('signup markets: Nigeria only by default; GB added by flag + allowlist; never drafts not listed', () => {
  const { signupMarkets } = require('../validators/internationalTenantApply');
  assert.deepEqual(signupMarkets({}).map((m) => m.id), ['NG']);
  assert.deepEqual(signupMarkets({ INTERNATIONAL_MARKETS_ACTIVE: 'GB-ENG' }).map((m) => m.id), ['NG'], 'allowlist without flag');
  const on = signupMarkets(ON);
  assert.deepEqual(on.map((m) => m.id), ['NG', 'GB-ENG']);
  const gb = on[1];
  assert.deepEqual([gb.currency, gb.callingCode, gb.postcode.required, gb.defaultLocale], ['GBP', '+44', true, 'en-GB']);
  assert.ok(new RegExp(gb.postcode.pattern).test('W1D 3RB'));
  assert.equal(Object.keys(gb).includes('tax'), false, 'no tax/compliance internals leak');
});
