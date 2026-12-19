'use strict';
const crypto = require('node:crypto');
const { marketError } = require('./errors');
const { internationalEnabled, activeMarketIds } = require('./flags');

const STATUSES = new Set(['draft', 'active', 'retired']);
const COMPLIANCE = new Set(['verified', 'unverified', 'unsupported', 'legacy']);

function fail(id, msg) { throw marketError('MARKET_CONFIG_INVALID', `Market ${id}: ${msg}`); }

function validateMarket(m) {
  const id = m?.id;
  if (typeof id !== 'string' || !/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(id)) fail(id, 'id must be ISO 3166-1/-2');
  if (id === 'US') fail(id, 'the US is configured state by state (US-XX), never as one market');
  if (!Number.isInteger(m.version) || m.version < 1) fail(id, 'version must be an integer >= 1');
  if (!STATUSES.has(m.status)) fail(id, `bad status ${m.status}`);
  if (m.country !== id.slice(0, 2)) fail(id, 'country must match id prefix');
  if ((id.includes('-') ? id : null) !== m.subdivision) fail(id, 'subdivision must equal id for subdivision markets, else null');
  if (!Intl.supportedValuesOf('currency').includes(m.currency)) fail(id, 'unsupported currency');
  try { new Intl.DateTimeFormat('en', { timeZone: m.timezone }); } catch { fail(id, 'bad timezone'); }
  if (!Array.isArray(m.locales) || !m.locales.includes(m.defaultLocale)) fail(id, 'defaultLocale must be in locales');
  for (const l of m.locales) { try { new Intl.Locale(l); } catch { fail(id, `bad locale ${l}`); } }
  const bp = m.tax?.vatStandardRateBp;
  if (!Number.isInteger(bp) || bp < 0 || bp > 10000) fail(id, 'vatStandardRateBp must be integer basis points');
  if (typeof m.tax.verified !== 'boolean') fail(id, 'tax.verified must be boolean');
  try { new RegExp(m.address.postcode.pattern); } catch { fail(id, 'bad postcode pattern'); }
  for (const key of ['taxTreatment', 'fiscalReceipt', 'eInvoicing'])
    if (!COMPLIANCE.has(m.compliance?.[key])) fail(id, `compliance.${key} invalid`);
  // Pilot guards (everything except the legacy Nigeria baseline).
  if (id !== 'NG') {
    if (m.delivery.crossBorderAlcohol !== false) fail(id, 'cross-border alcohol must be false');
    if (m.delivery.unattendedAlcoholHandover !== false) fail(id, 'unattended alcohol handover must be false');
    if (m.delivery.ageCheckAtHandover !== true) fail(id, 'age check at handover must be true');
    if (m.payments.platformHoldsFunds !== false) fail(id, 'platform must not hold funds');
    if (m.payments.checkoutOwner !== 'retailer') fail(id, 'pilot checkout must be retailer-owned');
    if (m.status === 'active' && (m.tax.verified !== true || m.alcohol.verified !== true))
      fail(id, 'cannot be active with unverified tax or alcohol rules');
  }
  return m;
}

function deepFreeze(o) {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
}

function createRegistry(defs) {
  const byKey = new Map();
  for (const d of defs) {
    validateMarket(d);
    const key = `${d.id}@${d.version}`;
    if (byKey.has(key)) fail(d.id, `duplicate version ${d.version}`);
    byKey.set(key, deepFreeze(structuredClone(d)));
  }
  const all = [...byKey.values()];

  function get(id, version) {
    if (version != null) {
      const m = byKey.get(`${id}@${version}`);
      if (!m) throw marketError('MARKET_NOT_FOUND', `Unknown market ${id}@${version}`, 404);
      return m;
    }
    const versions = all.filter((m) => m.id === id && m.status !== 'retired');
    if (!versions.length) throw marketError('MARKET_NOT_FOUND', `Unknown market ${id}`, 404);
    return versions.reduce((a, b) => (b.version > a.version ? b : a));
  }

  /** Most specific non-retired market for a destination: subdivision first, then country. */
  function resolve({ country, subdivision } = {}) {
    const latest = (id) => { try { return get(id); } catch { return null; } };
    return (subdivision && latest(subdivision)) || latest(String(country || '').toUpperCase()) || null;
  }

  /** NG is the legacy path and always trades; any other market needs flag + active file + allowlist. */
  function isLive(market, env = process.env) {
    if (market.id === 'NG') return true;
    return internationalEnabled(env) && market.status === 'active' && activeMarketIds(env).has(market.id);
  }

  return { get, resolve, isLive, list: () => all.slice() };
}

/** Immutable terms to store on an order/invoice. Hash proves the terms were not edited later. */
function snapshotTerms(m) {
  const terms = {
    marketId: m.id,
    version: m.version,
    currency: m.currency,
    timezone: m.timezone,
    vatStandardRateBp: m.tax.vatStandardRateBp,
    pricesIncludeTax: m.tax.pricesIncludeTax,
    taxVerified: m.tax.verified,
    checkoutOwner: m.payments.checkoutOwner,
  };
  const hash = crypto.createHash('sha256').update(JSON.stringify(terms)).digest('hex');
  return Object.freeze({ ...terms, hash });
}

const defaultRegistry = createRegistry(require('../../config/markets'));

module.exports = { createRegistry, validateMarket, snapshotTerms, registry: defaultRegistry };
