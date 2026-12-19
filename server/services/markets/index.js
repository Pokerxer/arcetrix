'use strict';
module.exports = {
  ...require('./registry'),
  ...require('./money'),
  ...require('./address'),
  ...require('./flags'),
  ...require('./sellerApproval'),
  ...require('./eligibility'),
  ...require('./handover'),
  ...require('./recall'),
  ...require('./checkoutDisclosure'),
  ...require('./tenantMarket'),
};
