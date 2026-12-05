'use strict';
//
// services/delivery/parcelFlow.js
//
// Flow scoping for the parcel (weight-based) delivery pricing path.
//
// The parcel model is the authoritative fee for MARKETPLACE checkout: the
// main-site checkout page is the only caller that quotes through
// `POST /api/shipping/estimate?checkout=true` and declares
// `shippingInfo.source = 'parcel'`. Tenant storefronts and every other flow
// keep the legacy `GET /api/shipping/calculate` zone pricing.
//
// The client declaration alone is not a boundary — a tenant-storefront
// request could declare the parcel source to be repriced on the cheaper
// weight-model sheet. The platform middleware injects the tenant headers
// (`x-tenant-slug` / `x-is-tenant-site`) on tenant subdomains only, never on
// the main marketplace, so their presence scopes a request to a tenant
// storefront. The charge guard and the order write gate IDENTICALLY on this
// helper — if they diverged, a tenant-scoped request would pass the guard on
// the parcel pipeline and then fail the order write on the zone pipeline
// after the money moved. Both cite this file.

const PARCEL_QUOTE_SOURCE = 'parcel';

/** A request scoped to a tenant storefront (platform middleware headers). */
function isTenantScopedRequest(req) {
  return Boolean(req && typeof req.get === 'function' &&
    (req.get('x-tenant-slug') || req.get('x-is-tenant-site')));
}

/**
 * Does this order take the parcel (weight-model) pricing path?
 * Marketplace-only: the parcel source declared by the checkout page, and no
 * tenant storefront scope on the request.
 */
function isParcelCheckoutRequest(shippingInfo, req) {
  return shippingInfo?.source === PARCEL_QUOTE_SOURCE && !isTenantScopedRequest(req);
}

module.exports = { PARCEL_QUOTE_SOURCE, isTenantScopedRequest, isParcelCheckoutRequest };
