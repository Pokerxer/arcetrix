'use strict';
//
// services/delivery/checkoutParcel.service.js
//
// The PAYABLE parcel rate for marketplace checkout — the single pricing
// function shared by the estimate response (display), the charge guard and
// the order write. All three call it (directly or through
// verifyParcelCheckoutRate), so the fee the customer saw, the fee the guard
// verified and the fee the order records agree by construction.
//
// Pricing: the weight model (parcelWeight + interstate-rates) is
// authoritative, with the legacy zone floor kept as a MINIMUM where it is
// higher — floor 0 when the standing free-delivery threshold is met, else
// min(zone fee, DISTANCE_MIN_FEE) = the ₦2,500 semantics the legacy order
// write enforces. Delivery option (doorstep default / park pickup) is
// selected by the caller; pickup is data-gated on confirmed carrier pickup
// locations (interstate-rates pickup.checkoutAvailable) and can never be
// charged while unconfirmed.

const SubProduct = require('../../models/SubProduct');
const Size = require('../../models/Size');
const Tenant = require('../../models/Tenant');
const { publicListingMatch } = require('../../constants/whatsappCatalogue');
const { retailSizeWhereClause } = require('../../constants/sizeChannels');
const { calculateShipping, DISTANCE_MIN_FEE, getFreeThreshold } = require('../../data/shipping-zones');
const { normaliseState, quoteInterstate } = require('../../data/interstate-rates');
const { ValidationError } = require('../../utils/errors');
const { cartWeightKg } = require('./parcelWeight');

const DELIVERY_OPTIONS = ['doorstep', 'pickup'];

/**
 * Normalise the requested delivery option. 'doorstep' is the default; any
 * other value is a client bug or a crafted request and fails the attempt.
 */
function normaliseDeliveryOption(option) {
  if (option === undefined || option === null || option === '') return 'doorstep';
  const value = String(option).trim().toLowerCase();
  if (DELIVERY_OPTIONS.includes(value)) return value;
  throw new ValidationError('Choose a valid delivery option');
}

/** A pickup point is a short free-text label the customer picked from the quote. */
function sanitisePickupPoint(point) {
  if (point === undefined || point === null) return '';
  const value = String(point).trim();
  if (!value) return '';
  if (value.length > 120) throw new ValidationError('Choose a pickup point from the list');
  return value;
}

/**
 * The legacy zone floor kept as a minimum where it is higher: 0 when the
 * standing free-delivery threshold is met, else min(zone fee,
 * DISTANCE_MIN_FEE) — the exact feeFloor semantics the legacy order write
 * enforces, never below the ₦2,500 intra-state level for non-free orders.
 */
function applyLegacyZoneFloor(fee, { state, lga, subtotal }) {
  const zoneQuote = calculateShipping(state, lga, subtotal);
  const floor = zoneQuote.isFree ? 0 : Math.min(zoneQuote.fee, DISTANCE_MIN_FEE);
  return Math.max(fee, floor);
}

const byId = rows => new Map(rows.map(row => [String(row._id), row]));

/**
 * Quote the payable parcel rate for the chosen delivery option.
 * @param {object} input
 * @param {Array}  input.items   validated checkout lines
 * @param {string} input.state   destination state
 * @param {string} [input.lga]   destination LGA
 * @param {number} input.subtotal server-priced merchandise subtotal (pre-discount)
 * @param {string} [input.option] 'doorstep' (default) | 'pickup'
 */
async function getParcelCheckoutRate({ items, state, lga, subtotal, option }) {
  if (!items.length || !normaliseState(state)) {
    throw new ValidationError('Add an item and select a delivery state to get a quote');
  }
  const optionType = normaliseDeliveryOption(option);
  const [listings, sizes] = await Promise.all([
    SubProduct.find({ ...publicListingMatch(), _id: { $in: items.map(line => line.subProductId) } })
      .select('_id tenant sellWithoutSizeVariants').lean(),
    Size.find({ ...retailSizeWhereClause(), _id: { $in: items.map(line => line.sizeId).filter(Boolean) } })
      .select('_id tenant subproduct status size volumeMl weightGrams shippingWeight unitsPerPack packaging dimensions').lean(),
  ]);
  const listingById = byId(listings);
  const sizeById = byId(sizes);
  const tenantById = byId(await Tenant.find({ _id: { $in: listings.map(listing => listing.tenant) }, status: 'approved' })
    .select('_id normalizedState').lean());
  const parcels = new Map();
  for (const line of items) {
    const listing = listingById.get(String(line.subProductId));
    const tenantId = String(listing?.tenant);
    if (!listing || !tenantById.has(tenantId)) {
      throw new ValidationError('An item in the cart is not available for delivery');
    }
    const size = line.sizeId ? sizeById.get(String(line.sizeId)) : undefined;
    if (line.sizeId ? !size || (size.status && size.status !== 'active') ||
        String(size.subproduct) !== String(listing._id) || String(size.tenant) !== tenantId
      : !listing.sellWithoutSizeVariants) {
      throw new ValidationError('A selected variant is not available for delivery');
    }
    if (!parcels.has(tenantId)) parcels.set(tenantId, []);
    parcels.get(tenantId).push({ quantity: line.quantity, size });
  }

  const destinationState = normaliseState(state);
  const groupQuotes = [...parcels].map(([tenantId, lines]) => quoteInterstate({
    originState: tenantById.get(tenantId).normalizedState,
    destinationState,
    destinationLga: lga,
    weightKg: cartWeightKg(lines).chargeableGrams / 1000,
  }));
  const quotes = groupQuotes.map(group => group[optionType]);

  // Park pickup is only payable once the rate table carries confirmed carrier
  // pickup locations — an unconfirmed option is an estimate, never a charge.
  if (optionType === 'pickup' && !quotes.some(quote => quote.checkoutAvailable)) {
    throw new ValidationError('Park collection is not available for paid checkout yet. Choose doorstep delivery to continue.');
  }
  const points = [...new Set(quotes.flatMap(quote => (quote.points || []).map(point => String(point.name || point))))];

  const freeThreshold = getFreeThreshold(destinationState);
  const fee = applyLegacyZoneFloor(
    subtotal >= freeThreshold ? 0 : quotes.reduce((total, quote) => total + quote.fee, 0),
    { state, lga, subtotal },
  );

  const isFreeCart = subtotal >= freeThreshold;
  const optionSummary = (type, label, quote) => ({
    type,
    label,
    currency: 'NGN',
    fee: isFreeCart ? 0 : applyLegacyZoneFloor(quote.fee, { state, lga, subtotal }),
    daysMin: quote.daysMin,
    daysMax: quote.daysMax,
    eta: quote.eta,
    checkoutAvailable: quote.checkoutAvailable !== false,
    points: (quote.points || []).map(point => String(point.name || point)),
  });

  return {
    fee,
    isFree: fee === 0,
    remaining: Math.max(0, freeThreshold - subtotal),
    freeThreshold,
    zone: quotes[0].zone,
    label: optionType === 'pickup' ? 'Park collection' : 'Doorstep delivery',
    deliveryDaysMin: Math.max(...quotes.map(quote => quote.daysMin)),
    deliveryDaysMax: Math.max(...quotes.map(quote => quote.daysMax)),
    optionType,
    ...(optionType === 'pickup' ? { points } : {}),
    options: [
      optionSummary('doorstep', 'Doorstep delivery', groupQuotes[0].doorstep),
      optionSummary('pickup', 'Park collection', groupQuotes[0].pickup),
    ],
    source: 'parcel',
  };
}

/**
 * Verify the fee the customer was shown against the same final pipeline the
 * order write resolves. Throws when anything changed between quote and
 * charge; returns the rate when the amount is sound.
 */
async function verifyParcelCheckoutRate({ quotedBaseFee, option, pickupPoint, ...input }) {
  const optionType = normaliseDeliveryOption(option);
  const point = sanitisePickupPoint(pickupPoint);
  const rate = await getParcelCheckoutRate({ ...input, option: optionType });
  if (rate.fee !== quotedBaseFee) {
    throw new ValidationError('Delivery fee could not be verified. Please refresh your delivery address and try again.');
  }
  // A paid collection must be at a point the quote itself offered.
  if (optionType === 'pickup' && rate.points.length && !rate.points.includes(point)) {
    throw new ValidationError('Choose a pickup point from the list');
  }
  return rate;
}

module.exports = {
  getParcelCheckoutRate,
  verifyParcelCheckoutRate,
  normaliseDeliveryOption,
  sanitisePickupPoint,
  applyLegacyZoneFloor,
};
