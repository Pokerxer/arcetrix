'use strict';
// Which markets a shopper may pick on the storefront, and how a choice scopes retailers.
//
// NG is the legacy market and is always listed. Any other market is listed when
// registry.isLive() is true (flag + allowlist + active, verified file), or — for local
// development only — when it is named in INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW, is
// allowlisted, the flag is on, AND the database is on localhost. Draft markets can
// therefore be browser-checked against a disposable DB but never reach production data.
// Currency always follows the market; nothing here converts money.
const { internationalEnabled, activeMarketIds } = require('./flags');
const { registry } = require('./registry');

const SUPPORTED_LANGUAGES = Object.freeze(['en', 'it', 'de']);

function idSet(value) {
  return new Set(String(value || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean));
}

function isLocalDb(env) {
  const uri = String(env.MONGODB_URI || '');
  return /^mongodb:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)(:\d+)?(\/|\?|$)/.test(uri);
}

function isPreview(market, env) {
  return market.id !== 'NG'
    && internationalEnabled(env)
    && activeMarketIds(env).has(market.id)
    && idSet(env.INTERNATIONAL_MARKETS_STOREFRONT_PREVIEW).has(market.id)
    && isLocalDb(env);
}

/** English plus the market's own languages, limited to the ones the storefront has strings for. */
function languagesFor(market) {
  const own = new Set(market.locales.map((l) => l.slice(0, 2).toLowerCase()));
  return SUPPORTED_LANGUAGES.filter((l) => l === 'en' || own.has(l));
}

function storefrontMarkets(env = process.env, reg = registry) {
  const latest = new Map();
  for (const m of reg.list()) {
    if (m.status === 'retired') continue;
    const prev = latest.get(m.id);
    if (!prev || m.version > prev.version) latest.set(m.id, m);
  }
  return [...latest.values()]
    .filter((m) => reg.isLive(m, env) || isPreview(m, env))
    .sort((a, b) => (a.id === 'NG' ? -1 : b.id === 'NG' ? 1 : a.name.localeCompare(b.name)))
    .map((m) => ({
      id: m.id,
      name: m.name,
      country: m.country,
      currency: m.currency,
      defaultLocale: m.defaultLocale,
      languages: languagesFor(m),
      preview: !reg.isLive(m, env),
    }));
}

/** A listed market id, or 'NG' for anything missing, unknown or not listed. */
function resolveStorefrontMarket(raw, env = process.env) {
  if (typeof raw !== 'string') return 'NG';
  const id = raw.trim().toUpperCase();
  if (!id || id === 'NG') return 'NG';
  return storefrontMarkets(env).some((m) => m.id === id) ? id : 'NG';
}

/**
 * Mongo clause limiting retailers to one market. NG also matches tenants with no
 * assignment (every tenant today). `prefix` is 'tenant.' after a $lookup, '' on Tenant.
 */
function marketTenantMatch(marketId, prefix = 'tenant.') {
  const key = `${prefix}marketAssignment.marketId`;
  return { [key]: !marketId || marketId === 'NG' ? { $in: [null, 'NG'] } : marketId };
}

/** Same rule for an already-loaded tenant document (JS filtering). */
function tenantInMarket(tenant, marketId) {
  const assigned = tenant?.marketAssignment?.marketId || null;
  return !marketId || marketId === 'NG' ? assigned === null || assigned === 'NG' : assigned === marketId;
}

module.exports = { storefrontMarkets, resolveStorefrontMarket, marketTenantMatch, tenantInMarket, SUPPORTED_LANGUAGES };
