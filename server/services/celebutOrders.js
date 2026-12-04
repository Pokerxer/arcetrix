'use strict';
const { createHash } = require('node:crypto');
const { Types } = require('mongoose');
const Order = require('../models/Order');
const catalogue = require('./celebutCatalogue.service');
const locationOrders = require('./storefrontLocationOrders');
const { resolveRevenueRates, resolveLineRates, resolveEffectiveUnitPrice } = require('../utils/pricing');
const { splitMerchandise } = require('../utils/revenueAgreement');
const { isAlcoholicType } = require('../constants/productTypes');
const { ValidationError, ConflictError, NotFoundError } = require('../utils/errors');
const oid = /^[a-f\d]{24}$/i;
const hash = value => createHash('sha256').update(value).digest('hex');
const minor = price => Math.round(price * 100);

function field(value, label, limit = 120, optional = false) {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit || /[\x00-\x1f\x7f]/.test(value)) {
    throw new ValidationError(`Invalid ${label}`);
  }
  return value.trim();
}

function normalize(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError('Order body required');
  const reference = field(body.reference, 'Celebut order reference', 80);
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 50) {
    throw new ValidationError('Provide 1–50 size offers');
  }
  const items = body.items.map(item => {
    if (typeof item?.productId !== 'string' || !oid.test(item.productId) ||
        typeof item?.sizeId !== 'string' || !oid.test(item.sizeId) ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 10000 ||
        !Number.isSafeInteger(item.unitPriceMinor) || item.unitPriceMinor < 1) {
      throw new ValidationError('Invalid product, size, quantity or unit price in kobo');
    }
    return { productId: item.productId.toLowerCase(), sizeId: item.sizeId.toLowerCase(),
      quantity: item.quantity, unitPriceMinor: item.unitPriceMinor };
  }).sort((a, b) => a.sizeId.localeCompare(b.sizeId));
  if (new Set(items.map(item => item.sizeId)).size !== items.length) {
    throw new ValidationError('Combine duplicate size offers into one line');
  }
  const address = body.recipient || {};
  const shippingAddress = {
    fullName: field(address.fullName, 'recipient name', 80),
    phone: field(address.phone, 'recipient phone', 16),
    addressLine1: field(address.addressLine1, 'street address', 250),
    city: field(address.city, 'city'),
    state: field(address.state, 'state'),
    country: 'Nigeria',
  };
  if (!/^\+?[0-9]{7,15}$/.test(shippingAddress.phone)) throw new ValidationError('Invalid recipient phone');
  return {
    reference, items, shippingAddress, ageVerified: body.ageVerified === true,
    customerPaymentReference: field(body.customerPaymentReference, 'Celebut customer payment reference'),
    giftMessage: field(body.giftMessage, 'gift message', 500, true),
  };
}

// Merchant queue states mapped onto the published fulfilment vocabulary.
const merchantState = {
  pending: 'pending', accepted: 'processing', picking: 'processing', partially_shipped: 'processing',
  shipped: 'shipped', delivered: 'delivered', cancelled: 'cancelled',
};

function orderSummary(order, merchantStates = []) {
  const states = merchantStates.length
    ? merchantStates.map(state => merchantState[state]).filter(Boolean)
    : Array.from(order.fulfillmentStatus?.values?.() || []);
  return {
    reference: order.celebut.reference, orderNumber: order.orderNumber, status: order.status,
    updatedAt: order.updatedAt,
    merchandiseTotalMinor: minor(order.subtotal), currency: order.currency,
    settlementStatus: order.paymentStatus,
    fulfillment: Array.from(new Set(states)),
  };
}

// Managed merchant fulfilment records seller progress on MerchantOrder rows, not on
// Order.fulfillmentStatus, so read those rows whenever the order was allocated to queues.
async function summarize(order) {
  if (!order.merchantFulfillmentVersion) return orderSummary(order);
  const rows = await require('../models/MerchantOrder').find({ order: order._id }).select('state').lean();
  return orderSummary(order, rows.map(row => row.state));
}

async function getOrder(number) {
  const row = await Order.findOne({ source: 'celebut', orderNumber: number }).lean();
  if (!row) throw new NotFoundError('Celebut order not found');
  return summarize({ ...row, fulfillmentStatus: new Map(Object.entries(row.fulfillmentStatus || {})) });
}

function orderLine(request, row, ageVerified) {
  if (!row || String(row.product._id) !== request.productId) throw new ConflictError('Size offer unavailable');
  const { variant, pricing, offer, size, product } = row;
  const quantity = request.quantity;
  if (quantity < variant.minOrderQuantity || quantity > variant.maxOrderableQuantity ||
      quantity % variant.orderIncrement !== 0) throw new ConflictError('Quantity unavailable for selected size');
  if (!ageVerified && (product.isAlcoholic || product.abv > 0 || isAlcoholicType(product.type))) {
    throw new ValidationError('Age verification is required for alcoholic products');
  }
  const unitPrice = resolveEffectiveUnitPrice(pricing, quantity);
  if (minor(unitPrice) !== request.unitPriceMinor) throw new ConflictError('Price changed for selected size');
  const packApplied = pricing.packUnitPrice != null && quantity >= pricing.packThreshold;
  const tenant = offer.pricingTenant;
  const model = tenant.revenueModel ?? 'markup';
  const rates = packApplied ? resolveLineRates(tenant, size, quantity) : resolveRevenueRates(tenant, 1);
  const rate = model === 'selling_price_markup' ? pricing.sellingPriceMarkupPct
    : model === 'commission' ? rates.commissionPct : rates.markupPct;
  const itemSubtotal = minor(unitPrice) * quantity / 100;
  return {
    product: product._id, subproduct: offer._id, size: size._id, tenant: tenant._id,
    warehouse: row.warehouse, productName: product.name, sizeName: variant.name, quantity, priceAtPurchase: unitPrice, itemSubtotal,
    ...splitMerchandise({ amount: itemSubtotal, quantity, model, rate,
      payout: packApplied ? pricing.packPlatformCostPrice : pricing.platformCostPrice }),
    revenueRateAtPurchase: rate, packRateApplied: packApplied,
  };
}

async function submit(allowedIds, body) {
  const input = normalize(body);
  const orderNumber = 'CB-' + hash(input.reference).slice(0, 32);
  const fingerprint = hash(JSON.stringify(input));
  const replay = async () => {
    const row = await Order.findOne({ source: 'celebut', orderNumber }).select('+celebut.fingerprint');
    if (!row) return null;
    if (row.celebut.fingerprint !== fingerprint) throw new ConflictError('Celebut reference already used for a different order');
    return { order: row, replayed: true };
  };
  const existing = await replay();
  if (existing) return existing;
  const productIds = [...new Set(input.items.map(item => item.productId))];
  if (productIds.some(id => !allowedIds.includes(id))) throw new ConflictError('Product is unavailable to Celebut');
  try {
    const offers = await catalogue.orderOffers(productIds);
    const items = input.items.map(item => orderLine(item, offers.get(item.sizeId), input.ageVerified));
    const subtotal = items.reduce((total, item) => total + minor(item.itemSubtotal), 0) / 100;
    const orderId = new Types.ObjectId();
    for (const [index, item] of items.entries()) {
      item.fulfillmentLineId = hash(`${orderId}:line:${index}`).slice(0, 24);
    }
    const order = await locationOrders.createMappedOrder({
      _id: orderId,
      source: 'celebut', orderNumber, items, subtotal, totalAmount: subtotal, shippingFee: 0, currency: 'NGN',
      celebut: { reference: input.reference, fingerprint, customerPaymentReference: input.customerPaymentReference, alertAfter: new Date() },
      status: 'confirmed', confirmedAt: new Date(), paymentStatus: 'pending', paymentMethod: 'bank_transfer',
      shippingMethod: 'partner_delivery', shippingAddress: input.shippingAddress, ageVerifiedAtOrderTime: input.ageVerified,
      gift: { isGift: true, to: input.shippingAddress.fullName, recipientPhone: input.shippingAddress.phone, message: input.giftMessage },
    }, [], { requireDefaultWarehouse: true, requireSameWarehouse: true });
    return { order, replayed: false };
  } catch (error) {
    const prior = await replay();
    if (prior) return prior;
    throw error;
  }
}

module.exports = { submit, getOrder, orderSummary, summarize, normalize, orderLine };
