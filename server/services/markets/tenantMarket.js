'use strict';
// The ONE place that decides whether a tenant runs on international market terms.
// Legacy contract: flag off, or no international marketAssignment → null, and callers
// keep their existing NGN behaviour unchanged. With the flag off no DB read happens.
const { internationalEnabled, activeMarketIds } = require('./flags');
const { registry, snapshotTerms } = require('./registry');

/** Pure: market for an already-loaded tenant (needs marketAssignment), or null for legacy. */
function marketForTenant(tenant, { env = process.env, reg = registry } = {}) {
  if (!internationalEnabled(env)) return null;
  const a = tenant?.marketAssignment;
  if (!a?.marketId || a.marketId === 'NG') return null;
  const market = reg.get(a.marketId, a.version);
  // ERM access for a draft market needs the explicit allowlist; marketplace stays gated by isLive.
  if (!ermAvailable(market, env)) return null;
  return market;
}

/** Arcetrix Core (ERM) may run in a market when it is NG, or the flag is on and the id is allowlisted. */
function ermAvailable(market, env = process.env) {
  if (market.id === 'NG') return true;
  return internationalEnabled(env) && activeMarketIds(env).has(market.id) && market.features.erm !== 'disabled';
}

/** Currency the tenant's books are kept in. 'NGN' for every legacy tenant. */
function ledgerCurrency(tenant, opts) {
  return marketForTenant(tenant, opts)?.currency || 'NGN';
}

/** Loads only what is needed. Returns { market, currency, timezone, terms } or null (legacy). */
async function tenantMarketContext(tenantId, { session, env = process.env } = {}) {
  if (!internationalEnabled(env) || !tenantId) return null;
  const Tenant = require('../../models/Tenant');
  const tenant = await Tenant.findById(tenantId).select('marketAssignment timezone').session(session || null).lean();
  const market = marketForTenant(tenant, { env });
  if (!market) return null;
  return { market, currency: market.currency, timezone: tenant.timezone || market.timezone, terms: snapshotTerms(market) };
}

/**
 * True when `currency` may be posted for this tenant. Legacy tenants: NGN/empty only (unchanged,
 * and no DB read while the flag is off). Market tenants: exactly their market currency.
 */
async function isLedgerCurrency(tenantId, currency, opts = {}) {
  const legacy = !currency || currency === 'NGN';
  if (!internationalEnabled(opts.env || process.env)) return legacy;
  const ctx = await tenantMarketContext(tenantId, opts);
  return ctx ? currency === ctx.currency : legacy;
}

module.exports = { marketForTenant, ermAvailable, ledgerCurrency, tenantMarketContext, isLedgerCurrency };
