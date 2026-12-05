// services/delivery/estimate.service.js
//
// Public pre-checkout delivery estimate — audit item 2.
//
// Takes cart lines (subProduct ids + quantities) and a destination
// (state, optional LGA), returns each delivery option with price and ETA
// ("1–2 days"). Orders route to tenants via SubProduct ownership; where the
// caller requests a generic estimate without a size, it may use a nearby
// seller. Once a size is selected, quote that seller's parcel.
//
// Public surface only: never exposes costPrice, vendor PII or tenant ids.

const SubProduct = require('../../models/SubProduct');
const Size = require('../../models/Size');
const Tenant = require('../../models/Tenant');
const { publicListingMatch } = require('../../constants/whatsappCatalogue');
const { retailSizeWhereClause } = require('../../constants/sizeChannels');
const { ValidationError } = require('../../utils/errors');
const { cartWeightKg } = require('./parcelWeight');
const { quoteInterstate, normaliseState, etaLabel } = require('../../data/interstate-rates');
const { getFreeThreshold } = require('../../data/shipping-zones');

const MAX_LINES = 50;
const MAX_QUANTITY = 999;

// Public-safe projections — costPrice and vendor fields are deliberately absent.
const SUBPRODUCT_FIELDS = '_id product tenant availableStock sellWithoutSizeVariants baseSellingPrice';
const SIZE_FIELDS = '_id subproduct tenant size volumeMl weightGrams shippingWeight unitsPerPack packaging dimensions sellingPrice discountValue discountType discountStart discountEnd isDefault availableStock stock reservedStock status';
const TENANT_FIELDS = '_id name slug normalizedState status';

const id = v => (v && v._id ? String(v._id) : String(v));

function validateInput(items, destination) {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_LINES) {
    throw new ValidationError(`Cart must contain between 1 and ${MAX_LINES} items`);
  }
  const seen = new Set();
  for (const line of items) {
    if (!line?.subProductId) throw new ValidationError('Each item needs a subProductId');
    const key = `${line.subProductId}:${line.sizeId || ''}`;
    if (seen.has(key)) throw new ValidationError('Duplicate variant in cart');
    seen.add(key);
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY) {
      throw new ValidationError('Item quantity must be between 1 and 999');
    }
  }
  const state = normaliseState(destination?.state || '');
  if (!state) throw new ValidationError('A destination state is required');
  return state;
}

// Marketplace-effective retail price of a variant (public data only).
function effectiveUnitPrice(size, subProduct) {
  let price = Number(size?.sellingPrice) || Number(subProduct?.baseSellingPrice) || 0;
  if (size?.discountValue > 0 && size.discountType) {
    const now = Date.now();
    const started = !size.discountStart || new Date(size.discountStart) <= now;
    const notEnded = !size.discountEnd || new Date(size.discountEnd) >= now;
    if (started && notEnded) {
      price = size.discountType === 'fixed'
        ? price - size.discountValue
        : price * (1 - size.discountValue / 100);
    }
  }
  return Math.max(0, price);
}

async function loadSizesFor(subProductIds) {
  if (!subProductIds.length) return [];
  return Size.find({ ...retailSizeWhereClause(), subproduct: { $in: subProductIds } }).select(SIZE_FIELDS).lean();
}

/**
 * Compute the delivery estimate.
 * @param {{ items: Array<{subProductId:string, sizeId?:string, quantity:number}>,
 *           destination: { state:string, lga?:string }}} input
 */
async function estimateDelivery({ items, destination }) {
  const destinationState = validateInput(items, destination);
  const destinationLga = (destination?.lga || '').trim();

  const cartSubProducts = await SubProduct.find({
    _id: { $in: items.map(i => i.subProductId) },
    ...publicListingMatch(),
  }).select(SUBPRODUCT_FIELDS).lean();

  for (const line of items) {
    const sp = cartSubProducts.find(row => id(row) === line.subProductId);
    if (!sp) throw new ValidationError('An item in the cart is not available for delivery');
  }

  // Same-Product alternatives from other tenants (marketplace routing pool).
  const unselectedListings = new Set(items.filter(line => !line.sizeId).map(line => line.subProductId));
  const productIds = [...new Set(cartSubProducts.filter(sp => unselectedListings.has(id(sp))).map(sp => id(sp.product)))];
  const alternatives = productIds.length ? await SubProduct.find({
    product: { $in: productIds },
    ...publicListingMatch(),
    status: { $in: ['active', 'low_stock'] },
    availableStock: { $gt: 0 },
  }).select(SUBPRODUCT_FIELDS).lean() : [];

  const tenantIds = [...new Set([...cartSubProducts, ...alternatives].map(sp => id(sp.tenant)))];
  const tenants = (await Tenant.find({
    _id: { $in: tenantIds },
    status: 'approved',
  }).select(TENANT_FIELDS).lean()).filter(t => id(t) && t.normalizedState);

  const tenantMap = new Map(tenants.map(t => [id(t), t]));

  const sizes = await loadSizesFor([...new Set([...cartSubProducts, ...alternatives].map(id))]);
  const activeSizes = new Map();
  for (const size of sizes) {
    if (size.status && size.status !== 'active') continue;
    const listingId = id(size.subproduct);
    if (!activeSizes.has(listingId)) activeSizes.set(listingId, []);
    activeSizes.get(listingId).push(size);
  }

  // Group by fulfilling tenant — each tenant ships its own items.
  const groups = new Map();
  for (const line of items) {
    const own = cartSubProducts.find(row => id(row) === line.subProductId);
    const candidates = line.sizeId ? [own] : [own, ...alternatives.filter(row =>
      id(row) !== id(own) && id(row.product) === id(own.product))];
    const offers = [];
    for (const listing of candidates) {
      const tenant = tenantMap.get(id(listing.tenant));
      if (!tenant) continue;
      const listingSizes = (activeSizes.get(id(listing)) || []).filter(size => id(size.tenant) === id(tenant));
      const eligible = line.sizeId ? listingSizes.filter(size => id(size) === line.sizeId) : listingSizes.filter(size =>
        (size.availableStock ?? ((size.stock || 0) - (size.reservedStock || 0))) >= line.quantity);
      const size = eligible.find(size => size.isDefault) || eligible[0];
      const sellWithoutSize = !line.sizeId && listing.sellWithoutSizeVariants && listing.availableStock >= line.quantity;
      if (size || sellWithoutSize) offers.push({ listing, tenant, size });
    }
    const offer = offers.find(({ tenant }) =>
      normaliseState(tenant.normalizedState).toLowerCase() === destinationState.toLowerCase()) || offers[0];
    if (!offer) {
      throw new ValidationError(line.sizeId ? 'A selected variant is not available' : 'An item in the cart is not available for delivery');
    }
    const { listing: subProduct, tenant, size } = offer;
    const group = groups.get(id(subProduct.tenant)) || {
      tenant,
      lines: [], subtotal: 0,
    };
    group.lines.push({ quantity: line.quantity, size: size || undefined });
    group.subtotal += effectiveUnitPrice(size, subProduct) * line.quantity;
    groups.set(id(subProduct.tenant), group);
  }

  const threshold = getFreeThreshold(destinationState);
  const isFree = [...groups.values()].reduce((sum, group) => sum + group.subtotal, 0) >= threshold;

  const groupQuotes = [...groups.values()].map(group => {
    const { chargeableGrams, weightKg } = cartWeightKg(group.lines);
    const quote = quoteInterstate({
      originState: group.tenant.normalizedState,
      destinationState,
      destinationLga,
      weightKg: chargeableGrams / 1000,
    });
    return { tenant: group.tenant, weightKg, quote };
  });

  const sum = key => groupQuotes.reduce((total, g) => total + g.quote[key].fee, 0);
  const maxDays = key => ({
    daysMin: Math.max(...groupQuotes.map(g => g.quote[key].daysMin)),
    daysMax: Math.max(...groupQuotes.map(g => g.quote[key].daysMax)),
  });
  const option = (type, label) => {
    const days = maxDays(type);
    return { type, label, currency: 'NGN', fee: isFree ? 0 : sum(type), eta: etaLabel(days.daysMin, days.daysMax), ...days };
  };

  const data = {
    currency: 'NGN',
    destination: { state: destinationState, lga: destinationLga || undefined },
    weightKg: Math.round(groupQuotes.reduce((t, g) => t + g.weightKg, 0) * 100) / 100,
    parcels: groupQuotes.length,
    isFree,
    sameStateFulfilled: groupQuotes.some(g => g.quote.intra),
    freeDeliveryThreshold: threshold,
    options: [
      option('doorstep', 'Doorstep delivery'),
      { ...option('pickup', 'Park collection estimate'), checkoutAvailable: false, points: [] },
    ],
    fulfilledBy: groupQuotes.map(g => ({
      name: g.tenant.name,
      slug: g.tenant.slug,
      state: g.tenant.normalizedState,
      items: g.quote.intra ? 'local' : 'interstate',
      weightKg: Math.round(g.weightKg * 100) / 100,
    })),
  };
  return data;
}

module.exports = { estimateDelivery, effectiveUnitPrice };
