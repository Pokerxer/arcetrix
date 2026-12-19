// node --test src/lib/market/market.test.mjs src/i18n/translate.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEGACY_NG, normaliseFx, normaliseMarkets, pickMarket, pickLanguage, marketHeaders, localeTag } from './market.ts';
import { formatMarketMoney, currencySymbol, convertMoney } from './money.ts';

const GB = { id: 'GB-ENG', name: 'England', country: 'GB', currency: 'GBP', defaultLocale: 'en-GB', languages: ['en'], preview: true };
const IT = { id: 'IT-MI', name: 'Milan', country: 'IT', currency: 'EUR', defaultLocale: 'it-IT', languages: ['en', 'it'], preview: true };
const CH = { id: 'CH-ZH', name: 'Zurich', country: 'CH', currency: 'CHF', defaultLocale: 'de-CH', languages: ['en', 'de'], preview: true };

test('Nigeria is always first, malformed entries and unknown languages dropped', () => {
  const list = normaliseMarkets([{ id: 'NG', name: 'Other' }, GB, { id: 'XX' }, { ...IT, languages: ['en', 'it', 'fr'] }]);
  assert.deepEqual(list.map((m) => m.id), ['NG', 'GB-ENG', 'IT-MI']);
  assert.equal(list[0], LEGACY_NG);
  assert.deepEqual(list[2].languages, ['en', 'it']);
  assert.deepEqual(normaliseMarkets(undefined), [LEGACY_NG]);
});

test('cookie values pick a listed market, else Nigeria', () => {
  const markets = [LEGACY_NG, GB];
  assert.equal(pickMarket('GB-ENG', markets).id, 'GB-ENG');
  assert.equal(pickMarket('gb-eng', markets).id, 'GB-ENG');
  assert.equal(pickMarket('IT-MI', markets).id, 'NG', 'not listed');
  assert.equal(pickMarket(undefined, markets).id, 'NG');
});

test('language must be offered by the market', () => {
  assert.equal(pickLanguage('it', IT), 'it');
  assert.equal(pickLanguage('it', GB), 'en');
  assert.equal(pickLanguage('de', CH), 'de');
  assert.equal(pickLanguage('fr', CH), 'en');
  assert.equal(pickLanguage(undefined, LEGACY_NG), 'en');
});

test('market header only for non-Nigerian markets, keeps other headers', () => {
  assert.equal(marketHeaders('GB-ENG', { Authorization: 'x' }).get('x-dh-market'), 'GB-ENG');
  assert.equal(marketHeaders('GB-ENG', { Authorization: 'x' }).get('authorization'), 'x');
  assert.equal(marketHeaders('NG').has('x-dh-market'), false);
  assert.equal(marketHeaders(null, { 'x-dh-market': 'GB-ENG' }).has('x-dh-market'), false);
});

test('money is formatted in the market currency, never converted', () => {
  assert.equal(formatMarketMoney(12.5, GB, 'en'), '£12.50');
  assert.match(formatMarketMoney(12.5, IT, 'it'), /^12,50\s€$/);
  assert.match(formatMarketMoney(1234.5, CH, 'de'), /CHF/);
  assert.equal(formatMarketMoney(15000, LEGACY_NG, 'en'), '₦15,000');
  assert.equal(currencySymbol(GB, 'en'), '£');
  assert.equal(localeTag('de', CH), 'de-CH');
});

test('convertMoney converts through the NGN base and refuses without a rate', () => {
  const fx = normaliseFx({ base: 'NGN', rates: { GBP: 0.000576, EUR: 0.000685, BAD: -1 }, fetchedAt: 'x', source: 't' });
  assert.equal(fx.rates.BAD, undefined);
  assert.equal(convertMoney(50000, 'NGN', 'GBP', fx).toFixed(2), '28.80');
  assert.equal(convertMoney(28.8, 'GBP', 'NGN', fx).toFixed(0), '50000');
  assert.equal(convertMoney(10, 'GBP', 'GBP', null), 10);
  assert.equal(convertMoney(10, 'NGN', 'CHF', fx), null);
  assert.equal(normaliseFx({ base: 'USD', rates: {} }), null);
});
