// controllers/shipping.controller.js
const asyncHandler = require('express-async-handler');
const naija        = require('naija-state-local-government');
const { listDeliveryLgas } = require('../data/nigeriaDeliveryAreas');
const {
  calculateShipping,
  FREE_THRESHOLD,
  FREE_THRESHOLD_OUTSIDE,
  getFreeThreshold,
  STATE_ZONES,
} = require('../data/shipping-zones');
const { WAREHOUSE } = require('../services/ors.service');
const { getDistanceShippingQuote } = require('../services/delivery/distanceShippingQuote');
const { isPerkEnabled, resolveFirstOrderPerk } = require('../services/firstOrderPerk.service');
const { FIRST_ORDER_PERK, normaliseState } = require('../services/firstOrderPerk.helpers');

const lagosHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: 'numeric', hourCycle: 'h23' });

/**
 * Fold the first-purchase delivery waiver into a quote.
 *
 * `fee` keeps its existing meaning — what the customer actually pays — so every
 * caller that already reads `fee`/`isFree` picks the waiver up for free. The
 * pre-waiver number is preserved as `baseFee`, which is what the order write
 * recomputes against; it must never recompute against the discounted figure or
 * the waiver would compound on itself.
 */
async function applyFirstOrderPerk(result, { user, subtotal, state }) {
  const baseFee = result.fee;

  const perk = await resolveFirstOrderPerk({ user, subtotal, state, baseFee });
  const fee  = perk.eligible ? perk.payableFee : baseFee;

  return {
    ...result,
    baseFee,
    fee,
    isFree: fee === 0,
    firstOrderPerk: {
      eligible:     perk.eligible,
      waivedAmount: perk.waivedAmount,
      payableFee:   perk.payableFee,
      reason:       perk.reason,
      minSubtotal:  perk.minSubtotal,
      maxWaiver:    perk.maxWaiver,
    },
  };
}

/**
 * GET /api/shipping/calculate
 *
 * Query params:
 *   state    – customer state
 *   lga      – customer LGA
 *   subtotal – cart subtotal in NGN
 *   lat, lon – customer coordinates (enables distance-based pricing)
 *   vendors  – comma-separated tenant IDs (enables multi-vendor route pricing)
 *   checkout – storefront quotes include the same-day Abuja window before noon Lagos time
 *
 * Logic:
 *   1. If customer coords provided:
 *      a. Fetch vendor locations for same-state tenants
 *      b. If 2+ vendors with locations → route pricing (warehouse→v1→v2→customer)
 *      c. Otherwise → direct warehouse→customer distance pricing
 *   2. Fallback: zone/LGA-based pricing
 */
const getShippingRate = asyncHandler(async (req, res) => {
  const {
    state = '',
    lga = '',
    subtotal = '0',
    lat,
    lon,
    vendors = '',
    checkout,
  } = req.query;

  const sub = parseFloat(subtotal) || 0;
  const sameDay = checkout === 'true' && normaliseState(state) === 'FCT - Abuja' &&
    Number(lagosHour.format(new Date())) < 12;
  const timing = sameDay ? { deliveryDaysMin: 0, deliveryDaysMax: 0 } : {};
  try {
    const distanceQuote = await getDistanceShippingQuote({
      state, subtotal: sub, latitude: lat, longitude: lon,
      vendorIds: typeof vendors === 'string' ? vendors.split(',').map(id => id.trim()).filter(Boolean) : [],
    });
    if (distanceQuote) {
      const result = await applyFirstOrderPerk(distanceQuote, { user: req.user, subtotal: sub, state });
      const threshold = getFreeThreshold(state);
      return res.json({
        success: true,
        data: {
          ...result,
          ...timing,
          freeThreshold: threshold,
          remaining: result.isFree ? 0 : Math.max(0, threshold - sub),
          warehouse: WAREHOUSE,
        },
      });
    }
  } catch (err) {
    console.warn('[Shipping] Google distance error, falling back to zone pricing:', err.message);
  }

  // ── Zone / LGA fallback ───────────────────────────────────────────────────
  const result = await applyFirstOrderPerk(
    calculateShipping(state, lga, sub),
    { user: req.user, subtotal: sub, state },
  );
  const threshold = getFreeThreshold(state);
  res.json({
    success: true,
    data: {
      ...result,
      ...timing,
      freeThreshold: threshold,
      remaining: result.isFree ? 0 : Math.max(0, threshold - sub),
      source: 'zone',
    },
  });
});

/**
 * GET /api/shipping/lgas?state=X
 */
const getLGAs = asyncHandler(async (req, res) => {
  const { state = '' } = req.query;
  res.json({ success: true, data: listDeliveryLgas(state) });
});

const getStates = asyncHandler(async (req, res) => {
  res.json({ success: true, data: naija.states().sort() });
});

const getZones = asyncHandler(async (req, res) => {
  res.json({ success: true, data: STATE_ZONES });
});

/**
 * GET /api/shipping/first-order-perk
 *
 * Cheap eligibility probe for the marketing surfaces — the header bar and the
 * cart banner need to know whether to advertise the offer long before a delivery
 * address exists. No fee is quoted here, so `eligible` answers "would this
 * customer qualify once they enter an Abuja address", not "is a waiver applied".
 *
 * Optional query params `subtotal` and `state` sharpen the answer where the
 * caller knows them (the cart page knows the subtotal), which is what lets the
 * banner say "add ₦12,000 more" instead of a generic pitch.
 */
const getFirstOrderPerk = asyncHandler(async (req, res) => {
  const { subtotal, state } = req.query;

  // With no state supplied, assume the perk zone: the question being asked is
  // whether this customer is eligible at all, not where they happen to live.
  const perk = await resolveFirstOrderPerk({
    user:     req.user,
    subtotal: subtotal !== undefined ? parseFloat(subtotal) || 0 : FIRST_ORDER_PERK.minSubtotal,
    state:    state || FIRST_ORDER_PERK.states[0],
    baseFee:  null,
  });
  const reason = !req.user && !(await isPerkEnabled()) ? 'disabled' : perk.reason;

  res.json({
    success: true,
    data: {
      ...perk,
      reason,
      signedIn:        !!req.user,
      subtotalApplied: subtotal !== undefined,
      // Audit item 3: publish the standing free-delivery thresholds alongside
      // the perk so storefront promo copy reads them from the server instead
      // of hard-coded amounts. Public-safe constants (data/shipping-zones);
      // additive — existing consumers ignore unknown fields.
      standingFreeDelivery: {
        fctThreshold:       FREE_THRESHOLD,
        elsewhereThreshold: FREE_THRESHOLD_OUTSIDE,
      },
    },
  });
});

module.exports = { getShippingRate, getLGAs, getStates, getZones, getFirstOrderPerk, applyFirstOrderPerk };
