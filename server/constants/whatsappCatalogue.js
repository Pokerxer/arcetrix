'use strict';

const { TENANT_PRIVATE } = require('./catalogScope');
const retailStatuses = ['active', 'low_stock', 'out_of_stock'];

// The staff order builder can use active internal listings. A storefront
// publication flag controls public discovery and checkout only.
const whatsappListingMatch = () => ({ $or: [
  { status: 'active' },
  { status: { $in: ['low_stock', 'out_of_stock'] }, isPublished: true, visibleInOnlineStore: { $ne: false } },
] });
const publicListingMatch = () => ({ status: { $in: retailStatuses }, isPublished: true, visibleInOnlineStore: { $ne: false } });

const isWhatsappProduct = product => Boolean(product && product.publicationScope !== TENANT_PRIVATE &&
  (!product.status || product.status === 'approved'));
const isWhatsappTenant = tenant => tenant?.status === 'approved' && tenant.isActive !== false &&
  ['active', 'trialing'].includes(tenant.subscriptionStatus);

module.exports = { whatsappListingMatch, publicListingMatch, isWhatsappProduct, isWhatsappTenant };
