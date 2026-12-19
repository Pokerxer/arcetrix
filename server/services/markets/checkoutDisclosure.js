'use strict';
// What the shopper must see before paying: legal seller, total, delivery terms, who refunds.
const { marketError } = require('./errors');
const { format } = require('./money');

function checkoutDisclosure({ market, retailer, total, delivery, locale = market.defaultLocale }) {
  if (total.currency !== market.currency)
    throw marketError('MONEY_CURRENCY_MISMATCH', `Total must be in ${market.currency}`);
  for (const field of ['legalName', 'registeredAddress', 'licenceRef', 'refundContact'])
    if (!retailer?.[field]) throw marketError('DISCLOSURE_INCOMPLETE', `Retailer ${field} is required`, 409);
  if (!delivery?.terms) throw marketError('DISCLOSURE_INCOMPLETE', 'Delivery terms are required', 409);
  const refundOwner = market.payments.checkoutOwner === 'retailer' ? retailer.legalName : 'DrinksHarbour';
  return {
    seller: { legalName: retailer.legalName, registeredAddress: retailer.registeredAddress, licenceRef: retailer.licenceRef },
    total: { ...total, display: format(total, locale) },
    delivery: { terms: delivery.terms, eta: delivery.eta || null, ageCheckOnHandover: market.delivery.ageCheckAtHandover === true },
    refunds: { handledBy: refundOwner, contact: retailer.refundContact },
    marketTermsVersion: `${market.id}@${market.version}`,
  };
}

/** UI must call this before labelling anything "compliant", "fiscal" or "e-invoice". */
function assertCompliantClaim(market, feature) {
  if (market.compliance?.[feature] !== 'verified')
    throw marketError('COMPLIANCE_UNVERIFIED', `${feature} is ${market.compliance?.[feature] || 'unknown'} in ${market.id}`, 409);
}

module.exports = { checkoutDisclosure, assertCompliantClaim };
