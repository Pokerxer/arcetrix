'use strict';

const { calculateShippingByDistance } = require('../../data/shipping-zones');
const { normaliseState } = require('../firstOrderPerk.helpers');
const { getRoadDistanceKm, getRouteDistanceKm } = require('../ors.service');

async function getDistanceShippingQuote({ state, subtotal, latitude, longitude, vendorIds = [] }) {
  if (!process.env.GOOGLE_PLACES_API_KEY || latitude == null || longitude == null ||
      String(latitude).trim() === '' || String(longitude).trim() === '') return null;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;

  let distanceKm;
  let stops = 0;
  if (vendorIds.length >= 2) {
    const tenants = await require('../../models/Tenant').find({
      _id: { $in: vendorIds },
      normalizedState: normaliseState(state),
      'location.lat': { $ne: null },
      'location.lon': { $ne: null },
    }, { 'location.lat': 1, 'location.lon': 1 }).lean();
    const locations = tenants.map(tenant => tenant.location)
      .filter(location => Number.isFinite(location?.lat) && Number.isFinite(location?.lon));
    if (locations.length) ({ distanceKm, stops } = await getRouteDistanceKm(locations, lat, lon));
  }
  if (distanceKm == null) distanceKm = await getRoadDistanceKm(lat, lon);
  return {
    ...calculateShippingByDistance(distanceKm, subtotal, state),
    source: 'google',
    routeType: stops >= 2 ? 'multi-vendor' : stops === 1 ? 'single-vendor' : 'direct',
    stops,
  };
}

async function getCheckoutDistanceShippingQuote({ items, shipping, subtotal }) {
  const listings = await require('../../models/SubProduct').find({
    _id: { $in: items.map(item => item.subProductId) },
  }).select('tenant').lean();
  const vendorIds = [...new Set(listings.map(listing => String(listing.tenant)))];
  return getDistanceShippingQuote({
    state: shipping.state, subtotal, vendorIds,
    latitude: shipping.coordinates?.latitude,
    longitude: shipping.coordinates?.longitude,
  });
}

module.exports = { getDistanceShippingQuote, getCheckoutDistanceShippingQuote };
