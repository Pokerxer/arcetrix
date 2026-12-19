'use strict';
// Milan (Città metropolitana di Milano, Lombardy) pilot — DRAFT. Unverified until pilots/italy-milan.md confirms.
module.exports = {
  id: 'IT-MI',
  version: 1,
  status: 'draft',
  country: 'IT',
  subdivision: 'IT-MI',
  name: 'Milano',
  currency: 'EUR',
  locales: ['it-IT', 'en-GB'],
  defaultLocale: 'it-IT',
  timezone: 'Europe/Rome',
  phone: { callingCode: '+39' },
  address: {
    requiredFields: ['street', 'city', 'postcode', 'province'],
    subdivisionLabel: 'Provincia',
    localAreaLabel: 'Comune',
    postcode: { required: true, pattern: '^\\d{5}$' },
  },
  tax: { vatStandardRateBp: 2200, pricesIncludeTax: true, verified: false, source: 'pending pilots/italy-milan.md' },
  payments: { checkoutOwner: 'retailer', providers: [], platformHoldsFunds: false },
  // D.L. 117/2007 art. 6: no takeaway alcohol sales 00:00–06:00; whether delivery is covered is OPEN (pilots/italy-milan.md).
  delivery: { crossBorderAlcohol: false, unattendedAlcoholHandover: false, ageCheckAtHandover: true },
  alcohol: { sale: 'pilot_draft', minimumAge: { default: 18 }, verified: false },
  features: { erm: 'draft', marketplace: 'draft', storefront: 'draft' },
  // Italy mandates e-invoicing (SdI) and fiscal receipts (RT); we support neither — never claim them.
  compliance: { taxTreatment: 'unverified', fiscalReceipt: 'unsupported', eInvoicing: 'unsupported' },
};
