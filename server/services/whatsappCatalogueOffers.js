'use strict';

const SubProduct = require('../models/SubProduct');
const { retailSizeWhereClause } = require('../constants/sizeChannels');
const { calculateSizePricing, applySubProductSale } = require('../utils/pricing');
const { defaultWarehouseField } = require('./marketplaceDefaultWarehouse');
const { selectionFields } = require('./marketplaceWarehouseStock');
const { whatsappWarehouseStock, maxWhatsappStock } = require('./whatsappWarehouseStock');
const { whatsappListingMatch, isWhatsappProduct, isWhatsappTenant } = require('../constants/whatsappCatalogue');

async function getWhatsappOffers(productIds) {
  const listings = await SubProduct.find({
    product: { $in: productIds },
    ...whatsappListingMatch(),
  }).select('product tenant sizes status costPrice baseSellingPrice isOnSale saleDiscountValue saleType saleStartDate saleEndDate')
    .populate([
      { path: 'product', select: 'type status publicationScope platformMarkup platformDiscount' },
      { path: 'tenant', select: 'name businessName status isActive subscriptionStatus revenueModel sellingPriceMarkupPercentage markupPercentage commissionPercentage packMarkupPercentage packCommissionPercentage packRateMinUnits ' + selectionFields + ' ' + defaultWarehouseField },
      { path: 'sizes', match: retailSizeWhereClause() },
    ]).lean();

  const candidates = await Promise.all(listings.map(async listing => {
    const { tenant, product } = listing;
    if (!isWhatsappProduct(product) || !isWhatsappTenant(tenant)) return null;
    const sizes = (listing.sizes || []).filter(size =>
      size && (!size.status || size.status === 'active') &&
      String(size.tenant) === String(tenant._id) &&
      String(size.subproduct) === String(listing._id)
    );
    if (!sizes.length) return null;
    if (require('./marketContext').enabled()) {
      const access = await require('./marketPolicy').evaluateMarketAccess({
        tenant, market: require('./marketContext').currentMarket(),
        category: require('./marketIngress').categoryFor(product), channel: 'marketplace',
      });
      if (!access.allowed) return null;
    }
    return { ...listing, sizes };
  }));

  const eligible = candidates.filter(Boolean);
  const locationsFor = await whatsappWarehouseStock(eligible);
  return eligible.flatMap(listing => {
    const sizes = listing.sizes.flatMap(size => {
      const stock = maxWhatsappStock(locationsFor(listing.tenant, listing, size));
      // Out-of-stock sizes are still offered (availableStock 0) so staff can
      // quote them; the builder warns and checkout still enforces stock.
      const capped = size.maxOrderQuantity > 0 ? Math.min(stock, size.maxOrderQuantity) : stock;
      const availableStock = capped > 0 ? capped : 0;
      const { finalPrice } = applySubProductSale(calculateSizePricing(
        size, listing.product, listing.tenant, listing.costPrice, listing.baseSellingPrice
      ), listing);
      if (!(finalPrice > 0)) return [];
      return [{
        sizeId: String(size._id),
        displayName: [size.displayName || size.size || 'Size', size.colorName, size.optionName].filter(Boolean).join(' · '),
        marketplacePrice: finalPrice,
        availableStock,
        sku: size.sku,
      }];
    });
    return sizes.length ? [{
      productId: String(listing.product._id),
      subProductId: String(listing._id),
      tenantId: String(listing.tenant._id),
      tenantName: listing.tenant.businessName || listing.tenant.name || 'Tenant',
      sizes,
    }] : [];
  });
}

module.exports = { getWhatsappOffers };
