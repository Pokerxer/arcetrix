'use strict';
const catalog = require('./storefrontCatalog.service');
const { normalizeCart, listingPrice, money, id, onlyKeys } = require('./storefrontPricing');
const { orderCurrency } = require('./storefrontCurrency');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const { resolveLineRates } = require('../utils/pricing');
const { shippingQuote } = require('./storefrontShipping.service');
async function quoteCart(tenant, body, session = null) {
  const input = normalizeCart(body);
  const products = await catalog.loadProducts(tenant, [...new Set(input.map(i => i.subProductId))], session);
  const sizes = await catalog.loadSizes(tenant, products, session);
  const orderItems = [], items = [], currencies = [], parentQuantities = new Map();
  for (const line of input) {
    const sp = products.find(row => id(row) === line.subProductId);
    if (!sp) throw new NotFoundError('Product not found or unavailable');
    const size = line.sizeId ? sizes.find(row => id(row) === line.sizeId && id(row.subproduct) === id(sp) && id(row.tenant) === id(tenant)) : null;
    if (line.sizeId && !size) throw new NotFoundError('Product variant not found');
    if (!size && !sp.sellWithoutSizeVariants) throw new ValidationError('Select a product variant');
    if (sp.product.isAlcoholic === true && body.ageVerified !== true) throw new ValidationError('Confirm the customer meets the legal drinking age');
    if (size && (line.quantity > (size.maxOrderQuantity || 1000) || line.quantity > (size.availableStock || 0))) {
      throw new ConflictError('Variant quantity exceeds available stock or order limit');
    }
    const quantity = (parentQuantities.get(id(sp)) || 0) + line.quantity;
    if (quantity > (sp.availableStock || 0)) throw new ConflictError('Insufficient product stock');
    parentQuantities.set(id(sp), quantity);
    // Each line keeps its own price and currency (never converted); one currency per order.
    const { price: unitPrice, currency: lineCurrency } = listingPrice(sp, size), subtotal = money(unitPrice * line.quantity);
    currencies.push(lineCurrency);
    const rates = resolveLineRates(tenant, size, line.quantity);
    const cost = size?.costPrice ?? sp.costPrice ?? 0;
    const model = tenant.revenueModel === 'selling_price_markup' ? 'selling_price_markup' : tenant.revenueModel === 'commission' ? 'commission' : 'markup';
    const payout = require('../utils/pricing').calcPlatformCostPrice(cost, unitPrice, model, rates.markupPct, rates.commissionPct);
    const split = require('../utils/revenueAgreement').splitMerchandise({ amount: subtotal,
      quantity: line.quantity, model, rate: model === 'selling_price_markup' ? 0 : model === 'commission' ? rates.commissionPct : rates.markupPct, payout });
    const direct = tenant.storefrontChannel;
    if (direct && !size) throw new ValidationError('Select a stock variant for this website');
    const directSplit = direct ? { tenantRevenueShare: subtotal, platformCommission: 0, vendorPriceAtPurchase: cost,
      tenantRevenueModel: 'commission', revenueRateAtPurchase: 0, revenuePolicyVersion: 'direct-website-v1', revenueBasisAmount: subtotal } : split;
    orderItems.push({ product: sp.product._id, subproduct: sp._id, size: size?._id || undefined,
      tenant: tenant._id, quantity: line.quantity, priceAtPurchase: unitPrice, itemSubtotal: subtotal,
      ...directSplit, ...(direct ? { warehouse: direct.warehouse } : {}), packRateApplied: direct ? false : rates.isPackRate });
    items.push({ subProductId: id(sp), sizeId: size ? id(size) : null, name: sp.product.name,
      quantity: line.quantity, unitPrice, subtotal });
  }
  const currency = orderCurrency(currencies);
  const subtotal = money(items.reduce((sum, row) => sum + row.subtotal, 0));
  const shipping = await shippingQuote(body, subtotal, tenant, currency);
  const total = money(subtotal + shipping.fee);
  if (!Number.isSafeInteger(Math.round(total * 100)) || total <= 0) throw new ValidationError('Invalid cart total');
  return { currency, items, subtotal, shippingFee: shipping.fee, total, shipping, orderItems };
}
function publicQuote(quote) {
  return { currency: quote.currency, items: quote.items, subtotal: quote.subtotal, shippingFee: quote.shippingFee,
    total: quote.total, shipping: quote.shipping };
}
module.exports = { quoteCart, publicQuote, shippingQuote };
