'use strict';

const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
require('../models/Tenant');
require('../models/Size');
require('../models/Brand');
require('../models/Tag');
require('../models/Flavor');
const details = require('./celebutProductDetails');
require('../models/Category');
require('../models/SubCategory');

const { NotFoundError } = require('../utils/errors');
const { canonicalReadMatch } = require('../constants/catalogScope');
const { marketplaceWhereClause } = require('../constants/catalogKind');
const { BEVERAGE_TYPES, isAlcoholicType } = require('../constants/productTypes');
const { retailSizeWhereClause } = require('../constants/sizeChannels');
const marketContext = require('./marketContext');
const { eligibleGroups } = require('./marketCatalog');
const { categoryFor } = require('./marketIngress');
const { defaultWarehouseField, resolveCheckoutDefault } = require('./marketplaceDefaultWarehouse');
const { selectionFields, scopeOffers } = require('./marketplaceWarehouseStock');
const { calculateSizePricing, applySubProductSale } = require('../utils/pricing');

const currency = 'NGN';
const id = row => String(row._id);
const ngnOrLegacy = { $in: [currency, null] };
const productMatch = {
  status: 'approved',
  isPublished: true,
  type: { $in: BEVERAGE_TYPES },
  ...canonicalReadMatch(),
  ...marketplaceWhereClause(),
};

function productQuery(ids) {
  return Product.find({ ...productMatch, ...(ids && { _id: ids }) })
    .select('name slug description shortDescription type brand category subCategory originCountry isAlcoholic abv images.url images.alt images.resourceType platformMarkup platformDiscount')
    .select(details.projection)
    .populate(details.populate)
    .populate(['brand', 'category', 'subCategory'].map(path => ({ path, select: 'name slug' })))
    .lean();
}

async function loadOffers(products) {
  if (!products.length) return [];
  const listings = await SubProduct.find({
    product: { $in: products.map(id) },
    status: { $in: ['active', 'low_stock', 'out_of_stock'] },
    isPublished: true,
    visibleInOnlineStore: { $ne: false },
    currency: ngnOrLegacy,
  }).select('product tenant sizes costPrice baseSellingPrice isOnSale saleType saleDiscountValue saleStartDate saleEndDate')
    .populate([
      {
        path: 'tenant',
        match: { status: 'approved', subscriptionStatus: { $in: ['active', 'trialing'] }, isActive: { $ne: false }, defaultCurrency: ngnOrLegacy },
        select: 'revenueModel sellingPriceMarkupPercentage markupPercentage commissionPercentage packMarkupPercentage packCommissionPercentage packRateMinUnits ' +
          selectionFields + ' ' + defaultWarehouseField,
      },
      {
        path: 'sizes',
        match: {
          ...retailSizeWhereClause(),
          status: { $in: ['active', null] },
          availability: { $in: ['available', 'in_stock', 'limited_stock', 'low_stock', 'out_of_stock', 'pre_order', null] },
          currency: ngnOrLegacy,
        },
        select: 'tenant subproduct status size displayName optionName isDefault image.url image.alt volumeMl costPrice sellingPrice wholesalePrice unitsPerPack packaging.type minOrderQuantity maxOrderQuantity orderIncrement sellingPriceMarkupOverridePct commissionPriceOverride packCommissionPriceOverride platformMarkupOverridePct packPlatformMarkupOverridePct',
      },
    ]).lean();
  const productById = new Map(products.map(product => [id(product), product]));
  const groups = marketContext.enabled() ? await eligibleGroups({ market: 'NG' }) : null;
  const eligibleTenants = groups && Object.fromEntries(Object.entries(groups)
    .map(([category, tenants]) => [category, new Set(tenants.map(String))]));

  return listings.flatMap(listing => {
    if (!listing.tenant) return [];
    const product = productById.get(String(listing.product));
    const tenantId = id(listing.tenant);
    if (eligibleTenants && !eligibleTenants[categoryFor(product)]?.has(tenantId)) return [];
    const sizes = listing.sizes.filter(size => String(size.tenant) === tenantId &&
      String(size.subproduct) === id(listing));
    return sizes.length ? [{ ...listing, sizes }] : [];
  });
}

async function variantsByProduct(products, onVariant) {
  const offers = await loadOffers(products);
  const tenants = new Map(offers.map(offer => [id(offer.tenant), offer.tenant]));
  const warehouses = new Map(await Promise.all([...tenants].map(async ([tenantId, tenant]) =>
    [tenantId, await resolveCheckoutDefault(tenant)])));
  const scoped = await scopeOffers(offers.map(offer => ({
    ...offer,
    tenant: { _id: offer.tenant._id, warehouseSettings: {
      marketplaceWarehouses: [warehouses.get(id(offer.tenant))].filter(Boolean),
    } },
    pricingTenant: offer.tenant,
  })));

  const productById = new Map(products.map(product => [id(product), product]));
  const variants = new Map(products.map(product => [id(product), []]));
  for (const offer of scoped) {
    const productId = String(offer.product);
    const product = productById.get(productId);
    for (const size of offer.sizes) {
      const prices = calculateSizePricing(size, product, offer.pricingTenant, offer.costPrice, offer.baseSellingPrice);
      const pricing = applySubProductSale(prices, offer);
      const { finalPrice, packUnitPrice, packThreshold } = pricing;
      if (!Number.isFinite(finalPrice) || finalPrice <= 0) continue;
      const minimumQuantity = Math.max(1, size.minOrderQuantity ?? 1);
      const increment = Math.max(1, Math.ceil(size.orderIncrement || 1));
      const stock = warehouses.get(id(offer.pricingTenant)) ? size.availableStock ?? 0 : 0;
      const limit = Math.min(stock, size.maxOrderQuantity || Infinity);
      const largestMultiple = Math.floor(limit / increment) * increment;
      const maxOrderableQuantity = largestMultiple >= minimumQuantity ? largestMultiple : 0;
      const variant = {
        id: id(size),
        name: [size.displayName || size.size, size.optionName].filter(Boolean).join(' · ') || 'Standard',
        volumeMl: size.volumeMl ?? null,
        ...(size.isDefault != null && { isDefault: size.isDefault }),
        ...(size.image?.url && { image: { url: size.image.url, alt: size.image.alt ?? null } }),
        unitPrice: finalPrice,
        packPrice: packUnitPrice > 0 && packThreshold > 0
          ? { minQuantity: packThreshold, unitPrice: packUnitPrice, totalPrice: Math.round(packThreshold * packUnitPrice * 100) / 100 } : null,
        unitsPerPack: size.unitsPerPack || 1,
        packagingType: size.packaging?.type || null,
        minOrderQuantity: minimumQuantity,
        orderIncrement: increment,
        maxOrderableQuantity,
        available: maxOrderableQuantity > 0,
      };
      variants.get(productId).push(variant);
      onVariant?.({ product, offer, size, pricing, variant, warehouse: warehouses.get(id(offer.pricingTenant)) });
    }
  }
  for (const rows of variants.values()) rows.sort((a, b) => a.id.localeCompare(b.id));
  return variants;
}

const taxonomy = value => value?.name ? { name: value.name, slug: value.slug ?? null } : null;

async function serialize(products) {
  const variants = await variantsByProduct(products);
  return products.filter(product => variants.get(id(product)).some(variant => variant.available)).map(product => ({
    id: id(product),
    ...details.publicDetails(product),
    slug: product.slug,
    name: product.name,
    description: product.description || product.shortDescription || null,
    type: product.type,
    brand: taxonomy(product.brand),
    category: taxonomy(product.category),
    subcategory: taxonomy(product.subCategory),
    originCountry: product.originCountry ?? null,
    alcoholic: product.isAlcoholic === true || isAlcoholicType(product.type) || product.abv > 0,
    abv: product.abv ?? null,
    images: (product.images || []).filter(image => image.url && image.resourceType !== 'video')
      .map(image => ({ url: image.url, alt: image.alt ?? null })),
    currency,
    variants: variants.get(id(product)),
  }));
}

async function listProducts(limit, cursor) {
  const data = [];
  const batchSize = Math.max(limit, 50);

  // Bound warehouse and pricing lookups per request. The cursor advances over
  // unavailable products as well, even when a response has no eligible rows.
  for (let batch = 0; batch < 4; batch++) {
    const products = await productQuery(cursor ? { $gt: cursor } : undefined)
      .sort({ _id: 1 }).limit(batchSize + 1);
    const candidates = products.slice(0, batchSize);
    if (!candidates.length) return { data, nextCursor: null };
    const available = await serialize(candidates);
    const remaining = limit - data.length;
    data.push(...available.slice(0, remaining));
    if (available.length > remaining) return { data, nextCursor: data.at(-1).id };

    const hasMore = products.length > batchSize;
    if (!hasMore) return { data, nextCursor: null };
    cursor = id(candidates.at(-1));
    if (data.length === limit) break;
  }
  return { data, nextCursor: cursor };
}

async function getProduct(productId) {
  const products = await productQuery(productId).limit(1);
  const [product] = await serialize(products);
  if (!product) throw new NotFoundError('Product not found');
  return product;
}

async function orderOffers(productIds) {
  const products = await productQuery({ $in: productIds });
  const offers = new Map();
  await variantsByProduct(products, row => offers.set(row.variant.id, row));
  return offers;
}

module.exports = { listProducts, getProduct, orderOffers };
