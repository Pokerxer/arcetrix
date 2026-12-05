// data/interstate-rates.js
//
// Weight-based interstate delivery rates — audit item 2.
//
// The old table in ./shipping-zones.js charges a flat fee per destination zone
// (Lagos = ₦20,000 regardless of whether the cart is one ₦9,000 bottle or two
// cartons), so small interstate orders were punishing and the charge was only
// discovered at checkout. This module replaces the INTERSTATE leg of that
// pricing with a parcel model: rate = base fee (covers the first INCLUDED_KG)
// plus a per-kg charge, per destination zone, with two first-class option
// estimates for doorstep delivery and potential park collection.
//
// Same-state orders (origin state === destination state) always price from the
// cheaper INTRA_STATE table regardless of the destination zone.
//
// Plain JS on purpose: operations edit rates here, no infra required.
// All money in NGN. Fees round to ₦100.

const MAX_FEE = 45_000; // safety ceiling per group, matches shipping-zones DISTANCE_MAX_FEE

const INCLUDED_KG = 2;      // doorstep base fee covers the first 2 kg
const PICKUP_INCLUDED_KG = 5; // parks charge per package, so more included weight
const ROUND_TO = 100;

// Same-state delivery (any origin → same state). Mirrors the FCT local band
// from shipping-zones.js so local orders keep today's price level.
const INTRA_STATE = {
  doorstep: { baseFee: 2_500, ratePerKg: 500, includedKg: INCLUDED_KG, daysMin: 1, daysMax: 2 },
  pickup:   { baseFee: 1_000, ratePerKg: 250, includedKg: PICKUP_INCLUDED_KG, daysMin: 1, daysMax: 1 },
};

// Destination zones — state groupings carried over from shipping-zones.js
// STATE_ZONES so the two systems agree on geography.
const DELIVERY_ZONES = [
  {
    id: 'fct',
    label: 'FCT (Abuja)',
    states: ['FCT - Abuja'],
    doorstep: { baseFee: 3_000, ratePerKg: 600, includedKg: INCLUDED_KG, daysMin: 1, daysMax: 2 },
    pickup:   { baseFee: 1_200, ratePerKg: 300, includedKg: PICKUP_INCLUDED_KG, daysMin: 1, daysMax: 1 },
  },
  {
    id: 'abuja_environs',
    label: 'Abuja Environs',
    states: ['Nasarawa', 'Niger', 'Kogi'],
    doorstep: { baseFee: 4_000, ratePerKg: 700, includedKg: INCLUDED_KG, daysMin: 1, daysMax: 2 },
    pickup:   { baseFee: 2_000, ratePerKg: 350, includedKg: PICKUP_INCLUDED_KG, daysMin: 1, daysMax: 2 },
  },
  {
    id: 'north_central',
    label: 'North Central',
    states: ['Kaduna', 'Plateau', 'Benue', 'Kwara'],
    doorstep: { baseFee: 5_500, ratePerKg: 800, includedKg: INCLUDED_KG, daysMin: 2, daysMax: 4 },
    pickup:   { baseFee: 2_500, ratePerKg: 400, includedKg: PICKUP_INCLUDED_KG, daysMin: 2, daysMax: 3 },
  },
  {
    id: 'southwest',
    label: 'Southwest',
    states: ['Lagos', 'Ogun', 'Oyo', 'Ondo', 'Osun', 'Ekiti'],
    doorstep: { baseFee: 6_000, ratePerKg: 1_000, includedKg: INCLUDED_KG, daysMin: 3, daysMax: 5 },
    pickup:   { baseFee: 2_500, ratePerKg: 400, includedKg: PICKUP_INCLUDED_KG, daysMin: 2, daysMax: 3 },
  },
  {
    id: 'southeast_southsouth',
    label: 'Southeast & South-South',
    states: ['Enugu', 'Anambra', 'Imo', 'Abia', 'Ebonyi',
             'Rivers', 'Delta', 'Edo', 'Bayelsa', 'Cross River', 'Akwa Ibom'],
    doorstep: { baseFee: 6_500, ratePerKg: 1_100, includedKg: INCLUDED_KG, daysMin: 3, daysMax: 5 },
    pickup:   { baseFee: 3_000, ratePerKg: 450, includedKg: PICKUP_INCLUDED_KG, daysMin: 2, daysMax: 4 },
  },
  {
    id: 'far_north',
    label: 'Far North',
    states: ['Kano', 'Katsina', 'Sokoto', 'Borno', 'Bauchi',
             'Gombe', 'Yobe', 'Kebbi', 'Zamfara', 'Jigawa', 'Adamawa', 'Taraba'],
    doorstep: { baseFee: 7_000, ratePerKg: 1_000, includedKg: INCLUDED_KG, daysMin: 4, daysMax: 7 },
    pickup:   { baseFee: 3_500, ratePerKg: 450, includedKg: PICKUP_INCLUDED_KG, daysMin: 3, daysMax: 5 },
  },
  {
    id: 'remote',
    label: 'Other / Remote',
    states: [], // catch-all for states not listed above
    catchAll: true,
    doorstep: { baseFee: 9_000, ratePerKg: 1_300, includedKg: INCLUDED_KG, daysMin: 5, daysMax: 10 },
    pickup:   { baseFee: 4_500, ratePerKg: 500, includedKg: PICKUP_INCLUDED_KG, daysMin: 4, daysMax: 7 },
  },
];

// Destination LGA-level deltas on top of the zone rate — outer/riverine LGAs
// cost more and take a day longer. Format: 'State|LGA' → { feeDelta, daysDelta }.
const LGA_DELTAS = {
  'Lagos|Epe':          { feeDelta: 1_500, daysDelta: 1 },
  'Lagos|Badagry':      { feeDelta: 1_500, daysDelta: 1 },
  'Lagos|Ikorodu':      { feeDelta: 1_000, daysDelta: 0 },
  'Lagos|Ibeju-Lekki':  { feeDelta: 1_000, daysDelta: 0 },
  'Bayelsa|Ogbia':      { feeDelta: 2_000, daysDelta: 1 },
  'Bayelsa|Brass':      { feeDelta: 2_500, daysDelta: 1 },
  'Delta|Burutu':       { feeDelta: 2_000, daysDelta: 1 },
  'Ogun|Ogun Waterside':{ feeDelta: 1_500, daysDelta: 1 },
};

// Same normalisation as models/Tenant.js so origin/destination comparisons use
// one canonical spelling.
function normaliseState(state) {
  if (!state) return '';
  const s = String(state).trim();
  if (/federal capital territory|fct/i.test(s) || /\babuja\b/i.test(s)) return 'FCT - Abuja';
  return s.replace(/\s+state$/i, '').trim();
}

function zoneForState(state) {
  const s = normaliseState(state);
  const zone = DELIVERY_ZONES.find(z =>
    z.states.some(name => name.toLowerCase() === s.toLowerCase()));
  return zone || DELIVERY_ZONES.find(z => z.catchAll);
}

function lgaDelta(state, lga) {
  if (!lga) return { feeDelta: 0, daysDelta: 0 };
  const s = normaliseState(state);
  const hit = LGA_DELTAS[`${s}|${lga}`];
  if (hit) return hit;
  const lower = String(lga).toLowerCase();
  const key = Object.keys(LGA_DELTAS).find(k => k.toLowerCase() === `${s}|${lower}`);
  return key ? LGA_DELTAS[key] : { feeDelta: 0, daysDelta: 0 };
}

const roundFee = fee => Math.round(fee / ROUND_TO) * ROUND_TO;

function etaLabel(daysMin, daysMax) {
  if (!Number.isFinite(daysMin) || !Number.isFinite(daysMax) || daysMax <= 0) return '';
  return daysMin === daysMax ? `${daysMin} day${daysMin === 1 ? '' : 's'}` : `${daysMin}–${daysMax} days`;
}

/**
 * Price one parcel group for one option type.
 * fee = baseFee + max(0, ceil(weightKg) − includedKg) × ratePerKg,
 * plus the destination-LGA delta, clamped to [baseFee, MAX_FEE].
 *
 * @returns {{ fee, daysMin, daysMax, eta, zone, intra }}
 */
function quoteOption(rate, { weightKg, zone, intra, lgaDeltas }) {
  const chargeable = Math.max(0, Math.ceil(weightKg || 0) - rate.includedKg);
  const fee = Math.min(MAX_FEE, Math.max(
    rate.baseFee,
    roundFee(rate.baseFee + chargeable * rate.ratePerKg + lgaDeltas.feeDelta),
  ));
  const daysMin = Math.max(1, rate.daysMin + lgaDeltas.daysDelta);
  const daysMax = Math.max(daysMin, rate.daysMax + lgaDeltas.daysDelta);
  return { fee, daysMin, daysMax, eta: etaLabel(daysMin, daysMax), zone: zone.id, intra };
}

/**
 * Quote a parcel group from one tenant's state to the customer's destination.
 * Returns a doorstep quote and an informational collection estimate.
 */
function quoteInterstate({ originState, destinationState, destinationLga = '', weightKg }) {
  const origin = normaliseState(originState);
  const destination = normaliseState(destinationState);
  const zone = zoneForState(destination);
  const intra = !!origin && origin.toLowerCase() === destination.toLowerCase();
  const lgaDeltas = lgaDelta(destination, destinationLga);
  return {
    intra,
    destinationZone: zone.id,
    doorstep: quoteOption(intra ? INTRA_STATE.doorstep : zone.doorstep, { weightKg, zone, intra, lgaDeltas }),
    pickup: {
      ...quoteOption(intra ? INTRA_STATE.pickup : zone.pickup, { weightKg, zone, intra, lgaDeltas }),
      points: [],
      checkoutAvailable: false,
    },
  };
}

module.exports = {
  DELIVERY_ZONES,
  INTRA_STATE,
  INCLUDED_KG,
  PICKUP_INCLUDED_KG,
  MAX_FEE,
  LGA_DELTAS,
  normaliseState,
  zoneForState,
  lgaDelta,
  quoteInterstate,
  etaLabel,
  roundFee,
};
