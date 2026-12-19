'use strict';
// Env-only flags. Defaults: everything off. No global alcohol switch exists by design.
function internationalEnabled(env = process.env) {
  return env.INTERNATIONAL_MARKETS_ENABLED === 'true';
}
function activeMarketIds(env = process.env) {
  return new Set(
    String(env.INTERNATIONAL_MARKETS_ACTIVE || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  );
}
module.exports = { internationalEnabled, activeMarketIds };
