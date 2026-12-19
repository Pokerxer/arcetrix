'use strict';
// Which stores may serve a delivery address. Filter first (hard rules), then rank.
const { marketError } = require('./errors');
const { evaluateApproval, categoryPermitted } = require('./sellerApproval');
const { normalizePostcode } = require('./address');

function covers(store, market, postcode) {
  const pc = normalizePostcode(market, postcode);
  if (!pc) return false;
  const c = store.coverage || {};
  if ((c.postcodes || []).some((p) => normalizePostcode(market, p) === pc)) return true;
  const compact = pc.replace(/\s/g, '');
  return (c.postcodePrefixes || []).some((p) => compact.startsWith(String(p).replace(/\s/g, '').toUpperCase()));
}

function rejectReasons(store, { destination, market, basket, registry, env, now }) {
  const reasons = [];
  if (!registry.isLive(market, env)) reasons.push('MARKET_NOT_LIVE');
  if (store.marketId !== market.id) reasons.push('STORE_OTHER_MARKET');
  if (store.country !== destination.country) reasons.push('CROSS_BORDER');
  if (!covers(store, market, destination.postcode)) reasons.push('POSTCODE_NOT_COVERED');
  if (!evaluateApproval(store.approval, { now }).canSell) reasons.push('SELLER_NOT_APPROVED');
  for (const line of basket) {
    if (line.category && !categoryPermitted(store.approval, line.category)) { reasons.push('CATEGORY_NOT_APPROVED'); break; }
  }
  for (const line of basket) {
    if ((store.stock?.[line.variantId] ?? 0) < line.qty) { reasons.push('OUT_OF_STOCK'); break; }
  }
  if (store.delivery?.fee?.currency !== market.currency) reasons.push('CURRENCY_MISMATCH');
  if (!Number.isFinite(store.delivery?.etaMinutes)) reasons.push('NO_DELIVERY_ESTIMATE');
  return reasons;
}

function rank(a, b) {
  return (
    a.delivery.etaMinutes - b.delivery.etaMinutes ||
    a.delivery.fee.amount - b.delivery.fee.amount ||
    (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
    String(a.locationId).localeCompare(String(b.locationId))
  );
}

/**
 * @param destination { country, subdivision?, postcode }
 * @param stores      [{ tenantId, locationId, marketId, country, coverage, approval, stock, delivery:{etaMinutes, fee}, distanceKm }]
 * @param basket      [{ variantId, qty, category? }]
 */
function eligibleStores({ destination, stores, basket, registry, env = process.env, now = new Date() }) {
  const market = registry.resolve(destination);
  if (!market) return { market: null, eligible: [], rejected: stores.map((s) => ({ locationId: s.locationId, reasons: ['NO_MARKET'] })) };
  const eligible = [];
  const rejected = [];
  for (const store of stores) {
    const reasons = rejectReasons(store, { destination, market, basket, registry, env, now });
    if (reasons.length) rejected.push({ locationId: store.locationId, reasons });
    else eligible.push(store);
  }
  return { market, eligible: eligible.sort(rank), rejected };
}

/** Pilot: one retailer and one dispatch location per order. */
function assertSingleRetailer(lines) {
  const keys = new Set(lines.map((l) => `${l.tenantId}|${l.locationId}`));
  if (keys.size > 1)
    throw marketError('MULTI_RETAILER_BASKET', 'An order can contain items from one store only', 409);
}

/** Server-side recheck at checkout: the chosen store must still pass every hard rule. */
function recheckAtCheckout({ destination, store, basket, registry, env, now }) {
  // Lines that name their store must all name THIS store.
  assertSingleRetailer([store, ...basket.filter((l) => l.tenantId != null && l.locationId != null)]);
  const { market, rejected } = eligibleStores({ destination, stores: [store], basket, registry, env, now });
  if (!market || rejected.length)
    throw marketError('CHECKOUT_NOT_ELIGIBLE', 'This store can no longer fulfil this order', 409, rejected[0]?.reasons || ['NO_MARKET']);
  return market;
}

module.exports = { eligibleStores, assertSingleRetailer, recheckAtCheckout, covers };
