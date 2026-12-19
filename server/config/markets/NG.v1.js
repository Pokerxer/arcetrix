'use strict';
// Nigeria baseline: describes TODAY's defaults so they can be snapshotted.
// Changing nothing here changes behaviour; legacy code still reads its own defaults.
module.exports = {
  id: 'NG',
  version: 1,
  status: 'active',
  country: 'NG',
  subdivision: null,
  name: 'Nigeria',
  currency: 'NGN',
  locales: ['en-NG'],
  defaultLocale: 'en-NG',
  timezone: 'Africa/Lagos',
  phone: { callingCode: '+234' },
  address: {
    requiredFields: ['street', 'city', 'state'],
    subdivisionLabel: 'State',
    localAreaLabel: 'LGA',
    postcode: { required: false, pattern: '^\\d{6}$' },
  },
  tax: { vatStandardRateBp: 750, pricesIncludeTax: false, verified: false, source: 'existing code default' },
  payments: { checkoutOwner: 'platform', providers: ['paystack', 'korapay'] },
  delivery: { crossBorderAlcohol: false, unattendedAlcoholHandover: 'legacy', ageCheckAtHandover: 'legacy' },
  alcohol: { sale: 'legacy', minimumAge: { default: 18 }, verified: false },
  features: { erm: 'active', marketplace: 'active', storefront: 'active' },
  compliance: { taxTreatment: 'legacy', fiscalReceipt: 'unsupported', eInvoicing: 'unsupported' },
};
