'use strict';
// England pilot — DRAFT. Facts are unverified until docs/saas/markets/pilots/england.md confirms them.
module.exports = {
  id: 'GB-ENG',
  version: 1,
  status: 'draft',
  country: 'GB',
  subdivision: 'GB-ENG',
  name: 'England',
  currency: 'GBP',
  locales: ['en-GB'],
  defaultLocale: 'en-GB',
  timezone: 'Europe/London',
  phone: { callingCode: '+44' },
  address: {
    requiredFields: ['street', 'city', 'postcode'],
    subdivisionLabel: null,
    localAreaLabel: null,
    postcode: { required: true, pattern: '^[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}$', uppercase: true },
  },
  tax: { vatStandardRateBp: 2000, pricesIncludeTax: true, verified: false, source: 'pending pilots/england.md' },
  payments: { checkoutOwner: 'retailer', providers: [], platformHoldsFunds: false },
  delivery: { crossBorderAlcohol: false, unattendedAlcoholHandover: false, ageCheckAtHandover: true },
  alcohol: { sale: 'pilot_draft', minimumAge: { default: 18 }, verified: false },
  features: { erm: 'draft', marketplace: 'draft', storefront: 'draft' },
  compliance: { taxTreatment: 'unverified', fiscalReceipt: 'unsupported', eInvoicing: 'unsupported' },
};
