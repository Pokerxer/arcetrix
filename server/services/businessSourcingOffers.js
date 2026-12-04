'use strict';

const SubProduct = require('../models/SubProduct');
const { isBeverageType } = require('../constants/productTypes');
const { retailSizeWhereClause } = require('../constants/sizeChannels');
const { whatsappListingMatch, isWhatsappProduct, isWhatsappTenant } = require('../constants/whatsappCatalogue');
const { defaultWarehouseField } = require('./marketplaceDefaultWarehouse');
const { selectionFields } = require('./marketplaceWarehouseStock');
const { whatsappWarehouseStock } = require('./whatsappWarehouseStock');
const marketContext = require('./marketContext');
const { categoryFor } = require('./marketIngress');
const { evaluateMarketAccess } = require('./marketPolicy');
const { calculateSizePricing, applySubProductSale } = require('../utils/pricing');

const key = value => String(value?._id ?? value);

function eligibleSizes(listing) {
  return (listing.sizes || []).filter(size =>
    size && (!size.status || size.status === 'active') &&
    (!size.currency || size.currency === 'NGN') &&
    key(size.tenant) === key(listing.tenant) &&
    key(size.subproduct) === key(listing)
  );
}

async function loadMarketplaceOffers(productIds, sourceIds = []) {
  if (!productIds.length) return new Map();
  const listings = await SubProduct.find({
    product: { $in: productIds },
    // Staff sourcing, like the WhatsApp order builder: any active listing is
    // sourceable; the storefront publication flag only gates public checkout.
    ...whatsappListingMatch(),
    currency: { $in: ['NGN', null] },
    ...(sourceIds.length && { _id: { $in: sourceIds } }),
  }).select('product tenant sizes costPrice baseSellingPrice isOnSale saleDiscountValue saleType saleStartDate saleEndDate')
    .sort({ _id: 1 })
    .populate([
      { path: 'product', select: 'type status publicationScope category platformMarkup platformDiscount' },
      { path: 'tenant', select: 'name businessName status isActive subscriptionStatus businessType revenueModel sellingPriceMarkupPercentage markupPercentage commissionPercentage packMarkupPercentage packCommissionPercentage packRateMinUnits ' + selectionFields + ' ' + defaultWarehouseField },
      { path: 'sizes', match: retailSizeWhereClause(), select: 'tenant subproduct status currency size displayName optionName volumeMl unitsPerPack packaging.type minOrderQuantity maxOrderQuantity sellingPrice costPrice wholesalePrice sellingPriceMarkupOverridePct commissionPriceOverride packCommissionPriceOverride platformMarkupOverridePct packPlatformMarkupOverridePct' },
    ]).lean();

  const valid = await Promise.all(listings.map(async listing => {
    const { tenant, product } = listing;
    if (!isWhatsappProduct(product) || !isBeverageType(product.type) || !isWhatsappTenant(tenant)) return null;
    if (marketContext.enabled() && !(await evaluateMarketAccess({
      tenant, market: marketContext.currentMarket(), category: categoryFor(product), channel: 'marketplace',
    })).allowed) return null;
    return { ...listing, sizes: eligibleSizes(listing) };
  }));
  const candidates = valid.filter(listing => listing?.sizes.length);
  const locationsFor = await whatsappWarehouseStock(candidates);
  const byProduct = new Map();
  for (const listing of candidates) {
    const sizes = listing.sizes.map(size => {
      const { platformCostPrice, packPlatformCostPrice, finalPrice, packUnitPrice, packThreshold } =
        applySubProductSale(calculateSizePricing(size, listing.product, listing.tenant, listing.costPrice, listing.baseSellingPrice), listing);
      const warehouses = locationsFor(listing.tenant, listing, size).map(location => ({
        warehouseId: location.warehouse,
        availableStock: location.stock,
      }));
      return {
        sizeId: key(size),
        displayName: [size.displayName || size.size, size.optionName].filter(Boolean).join(' · '),
        availableStock: warehouses.reduce((sum, warehouse) => sum + warehouse.availableStock, 0),
        sizeName: size.size || size.displayName,
        optionName: size.optionName,
        volumeMl: size.volumeMl,
        unitsPerPack: size.unitsPerPack,
        packagingType: size.packaging?.type,
        minOrderQuantity: size.minOrderQuantity,
        maxOrderQuantity: size.maxOrderQuantity,
        platformCostPrice, packPlatformCostPrice, finalPrice, packUnitPrice, packThreshold,
        warehouses,
      };
    });
    const productId = key(listing.product);
    if (!byProduct.has(productId)) byProduct.set(productId, []);
    byProduct.get(productId).push({
      tenantId: key(listing.tenant),
      tenantName: listing.tenant.businessName || listing.tenant.name,
      subProductId: key(listing),
      sizes,
    });
  }
  return byProduct;
}

module.exports = { loadMarketplaceOffers };
