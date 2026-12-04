'use strict';

const { isObjectIdOrHexString } = require('mongoose');
const { ValidationError, ConflictError } = require('../utils/errors');
const Product = require('../models/Product');
const { eligibleCatalogue } = require('./businessRequestCatalogue');
const Supplier = require('../models/businessSourcingSupplier');
const { loadMarketplaceOffers } = require('./businessSourcingOffers');
const { marketplaceRates, rateAt, catalogueVariantMatch } = require('./businessSourcingRecommendation');

const marketplaceFields = ['tenantId', 'subProductId', 'sizeId', 'warehouseId'];
const offerFields = ['supplierId', ...marketplaceFields, 'productId', 'marketplaceAutomatic', 'manualCost', 'availableQuantity', 'allocatedQuantity', 'minimumQuantity',
  'unitCost', 'transportCost', 'leadDays', 'verifiedAt', 'validUntil', 'alternativeName', 'reference', 'notes'];
const numericFields = ['availableQuantity', 'allocatedQuantity', 'minimumQuantity', 'unitCost', 'transportCost', 'leadDays'];
const key = id => String(id?._id ?? id);
const pick = (input, fields) => Object.fromEntries(fields.filter(field => input[field] !== undefined)
  .map(field => [field, input[field]]));

function parseSourcingOffer(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('Enter a valid supplier offer');
  const quote = pick(input, offerFields);
  if (quote.marketplaceAutomatic !== undefined && (typeof quote.marketplaceAutomatic !== 'boolean' || quote.supplierId)) {
    throw new ValidationError('Automatic pricing requires a marketplace source');
  }
  if (quote.productId !== undefined && (!quote.marketplaceAutomatic || !isObjectIdOrHexString(quote.productId))) {
    throw new ValidationError('Choose a valid catalogue product for automatic sourcing');
  }
  const hasMarketplaceFields = marketplaceFields.some(field => quote[field]);
  if (quote.supplierId ? hasMarketplaceFields || !isObjectIdOrHexString(quote.supplierId)
    : !marketplaceFields.every(field => isObjectIdOrHexString(quote[field]))) {
    throw new ValidationError('Choose an external supplier or a complete marketplace stock location');
  }
  for (const field of numericFields) {
    if (quote[field] !== undefined && (typeof quote[field] !== 'number' || !Number.isFinite(quote[field]))) {
      throw new ValidationError('Supplier offer amounts and quantities must be numbers');
    }
  }
  if (quote.allocatedQuantity > 0 && quote.unitCost === undefined) {
    throw new ValidationError('Record a confirmed supplier unit cost before allocating stock');
  }
  return quote;
}

async function verifySources(item, quotes) {
  const externalIds = quotes.filter(quote => quote.supplierId && !quote.manualCost).map(quote => quote.supplierId);
  const marketplaceIds = quotes.filter(quote => quote.subProductId && !quote.manualCost).map(quote => quote.subProductId);
  const productIds = [...new Set(quotes.filter(quote => quote.productId && !quote.manualCost).map(quote => key(quote.productId)))];
  const offerProductIds = [...new Set([...productIds, ...(item.product ? [key(item.product)] : [])])];
  const [suppliers, marketplace, products] = await Promise.all([
    externalIds.length ? Supplier.find({ _id: { $in: externalIds } }).select('status').lean() : [],
    marketplaceIds.length && offerProductIds.length ? loadMarketplaceOffers(offerProductIds, marketplaceIds) : new Map(),
    productIds.length ? Product.find({ ...eligibleCatalogue(), _id: { $in: productIds } }).select('name').lean() : [],
  ]);
  const suppliersById = new Map(suppliers.map(supplier => [key(supplier), supplier]));
  const productsById = new Map(products.map(product => [key(product), product]));
  const used = new Set();
  for (const quote of quotes) {
    // Manual-cost lines have no supplier to verify — the platform cost is the record.
    if (quote.manualCost) continue;
    const sourceKey = quote.supplierId ? [quote.supplierId, quote.alternativeName?.toLowerCase()].join(':')
      : marketplaceFields.map(field => key(quote[field])).join(':');
    if (used.has(sourceKey)) throw new ValidationError('Combine duplicate offers for the same source');
    used.add(sourceKey);
    if (quote.supplierId) {
      const supplier = suppliersById.get(key(quote.supplierId));
      if (!supplier || (quote.allocatedQuantity > 0 && supplier.status !== 'verified')) {
        throw new ValidationError('Choose a verified external supplier before allocating its stock');
      }
      continue;
    }
    const productId = key(quote.productId ?? item.product);
    const listing = (marketplace.get(productId) || []).find(offer => offer.tenantId === key(quote.tenantId) &&
      offer.subProductId === key(quote.subProductId));
    const size = listing?.sizes.find(option => option.sizeId === key(quote.sizeId));
    const warehouse = size?.warehouses.find(location => key(location.warehouseId) === key(quote.warehouseId));
    if (!warehouse) throw new ValidationError('Marketplace source does not belong to the requested product and warehouse');
    const product = productsById.get(productId);
    const selection = quote.productId && product ? catalogueVariantMatch(item, product, size) : null;
    if (quote.productId && !selection) throw new ValidationError('This catalogue variant cannot source the requested line');
    if (selection) Object.assign(quote, selection.fields);
    const rates = quote.marketplaceAutomatic ? marketplaceRates(selection?.terms || item, size, warehouse) : null;
    if (quote.marketplaceAutomatic && !rates) {
      throw new ConflictError('This marketplace offer has changed. Refresh the marketplace selection.');
    }
    const available = rates?.stock ?? warehouse.availableStock;
    if (quote.allocatedQuantity > available) {
      throw new ConflictError('The selected warehouse no longer has enough available stock');
    }
    if (rates && quote.allocatedQuantity > 0 && quote.allocatedQuantity < rates.minimum) {
      throw new ConflictError('This allocation is below the marketplace order minimum. Refresh the marketplace selection.');
    }
    if (rates && rateAt(rates, quote.allocatedQuantity).cost / 100 !== quote.unitCost) {
      throw new ConflictError('Marketplace pricing has changed. Refresh the marketplace selection.');
    }
    if (rates) {
      quote.verifiedAt = new Date();
      quote.unitsPerRequested = rates.units;
      quote.packSize = item.sourcingPackSize ?? (size.unitsPerPack || 1);
    }
    quote.availableQuantity = available;
  }
}

module.exports = { parseSourcingOffer, verifySources, pick };
