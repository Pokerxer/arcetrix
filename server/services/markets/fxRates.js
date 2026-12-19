// Live exchange rates for DISPLAY conversion on the storefront (never for charging).
// Source: open.er-api.com (ExchangeRate-API open access): no key, daily updates, NGN base.
// Rates are cached in memory for FX_CACHE_MS; on a failed refresh the last good set is kept.
// When no set has ever loaded, `getFxRates()` resolves to null and the storefront shows
// prices in their own currency instead of guessing. See services/markets/README.md rule 11.

const FX_URL = 'https://open.er-api.com/v6/latest/NGN';
const FX_CACHE_MS = 12 * 60 * 60 * 1000;
const FX_TIMEOUT_MS = 4000;
const RETRY_AFTER_FAIL_MS = 10 * 60 * 1000;

let cached = null; // { base, rates, fetchedAt, source }
let lastAttempt = -Infinity;
let inflight = null;

/** Validates the provider body into { base:'NGN', rates:{CODE:units per 1 NGN} } or null. */
function parseRates(body, wanted) {
  if (!body || body.result !== 'success' || body.base_code !== 'NGN' || !body.rates) return null;
  const rates = { NGN: 1 };
  for (const code of wanted) {
    const r = Number(body.rates[code]);
    if (code !== 'NGN' && Number.isFinite(r) && r > 0) rates[code] = r;
  }
  const updated = Date.parse(body.time_last_update_utc || '') || Date.now();
  return { base: 'NGN', rates, fetchedAt: new Date(updated).toISOString(), source: 'open.er-api.com' };
}

async function refresh(wanted, fetchImpl, now) {
  lastAttempt = now;
  try {
    const res = await fetchImpl(FX_URL, { signal: AbortSignal.timeout(FX_TIMEOUT_MS) });
    if (!res.ok) return cached;
    const parsed = parseRates(await res.json(), wanted);
    if (parsed) cached = { ...parsed, loadedAt: now };
  } catch {
    // keep the last good set
  }
  return cached;
}

/**
 * Rates for `currencies` against NGN, or null. Only call when a non-Nigerian market is
 * listed: Nigeria alone never triggers an outside request.
 */
async function getFxRates(currencies, { fetchImpl = fetch, now = Date.now() } = {}) {
  const wanted = [...new Set(currencies.filter((c) => typeof c === 'string'))];
  const fresh = cached && now - cached.loadedAt < FX_CACHE_MS && wanted.every((c) => cached.rates[c]);
  if (fresh) return strip(cached);
  // Stale or missing: refresh, but at most once per RETRY_AFTER_FAIL_MS after a failure.
  if (!inflight && now - lastAttempt >= RETRY_AFTER_FAIL_MS) {
    inflight = refresh(wanted, fetchImpl, now).finally(() => { inflight = null; });
  }
  if (inflight) await inflight;
  return cached ? strip(cached) : null;
}

function strip(c) {
  return { base: c.base, rates: { ...c.rates }, fetchedAt: c.fetchedAt, source: c.source };
}

function _resetFxCache() { cached = null; lastAttempt = -Infinity; inflight = null; }

module.exports = { getFxRates, parseRates, _resetFxCache, FX_URL };
