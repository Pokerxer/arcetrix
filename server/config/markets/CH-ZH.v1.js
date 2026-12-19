'use strict';
// Canton of Zurich pilot — DRAFT. Unverified until pilots/switzerland-zurich.md confirms.
module.exports = {
  id: 'CH-ZH',
  version: 1,
  status: 'draft',
  country: 'CH',
  subdivision: 'CH-ZH',
  name: 'Zürich',
  currency: 'CHF',
  locales: ['de-CH', 'en-GB'],
  defaultLocale: 'de-CH',
  timezone: 'Europe/Zurich',
  phone: { callingCode: '+41' },
  address: {
    requiredFields: ['street', 'city', 'postcode'],
    subdivisionLabel: 'Kanton',
    localAreaLabel: 'Gemeinde',
    postcode: { required: true, pattern: '^\\d{4}$' },
  },
  tax: { vatStandardRateBp: 810, pricesIncludeTax: true, verified: false, source: 'pending pilots/switzerland-zurich.md' },
  // Art. 20a MWSTG (since 2025-01-01) may make a platform that hosts the sale the VAT supplier:
  // build only the redirect-to-retailer flow for CH until a Swiss tax adviser rules (pilots/switzerland-zurich.md S20).
  payments: { checkoutOwner: 'retailer', providers: [], platformHoldsFunds: false },
  // BLV letter 2025-07-07: DOB field / 18+ checkbox / card is NOT an online age check; ID-based check is (pilot row).
  delivery: { crossBorderAlcohol: false, unattendedAlcoholHandover: false, ageCheckAtHandover: true },
  // Federal law: beer/wine 16, spirits 18 — category-specific; unverified until research confirms.
  alcohol: { sale: 'pilot_draft', minimumAge: { default: 18, beer: 16, wine: 16, spirits: 18 }, verified: false },
  features: { erm: 'draft', marketplace: 'draft', storefront: 'draft' },
  compliance: { taxTreatment: 'unverified', fiscalReceipt: 'unsupported', eInvoicing: 'unsupported' },
};
