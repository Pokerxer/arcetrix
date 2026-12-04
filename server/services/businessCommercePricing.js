'use strict';

const { ValidationError, ConflictError } = require('../utils/errors');
const { KORAPAY_MINIMUM } = require('./whatsappInvoiceBalance');
const { calculateShipping } = require('../data/shipping-zones');
const text = (value, limit = 300) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const minor = value => Math.round(Number(value) * 100);
const major = value => value / 100;

function money(value, label) {
  if (typeof value !== 'number' || value < 0 || !Number.isSafeInteger(minor(value)) || major(minor(value)) !== value) {
    throw new ValidationError(`${label} must be a non-negative amount with up to two decimal places`);
  }
  return minor(value);
}

function date(value, label) {
  const result = typeof value === 'string' ? new Date(value) : null;
  if (!result || !Number.isFinite(result.getTime())) throw new ValidationError(`Provide a valid ${label}`);
  return result;
}

function calculateQuote(request, body = {}, now = new Date()) {
  const productItems = request.items.filter(item => !item.lineType || item.lineType === 'product');
  if (!Array.isArray(body.lines) || !body.lines.length || body.lines.length > productItems.length) {
    throw new ValidationError('Add at least one quotation line from the request');
  }
  const validUntil = date(body.validUntil, 'quotation expiry date');
  if (validUntil <= now) throw new ValidationError('Quotation expiry must be in the future');
  const asked = new Map(productItems.map(item => [String(item._id), item]));
  const seen = new Set();
  const lines = [];
  let subtotalMinor = 0;
  let discountMinor = 0;
  let taxMinor = 0;

  for (const line of body.lines) {
    const item = asked.get(line?.requestItem);
    if (!item) throw new ValidationError('Quotation line is outside the request');
    if (seen.has(line.requestItem)) throw new ValidationError('Duplicate quotation line');
    seen.add(line.requestItem);

    const { quantity } = line;
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > item.quantity) {
      throw new ValidationError('Quotation quantity must be a positive whole number within the requested quantity');
    }
    if (quantity < item.quantity && !request.allowPartial) throw new ValidationError('Buyer did not permit partial fulfilment');
    const unitPrice = money(line.unitPrice, 'Unit price');
    const discountAmount = money(line.discountAmount ?? 0, 'Line discount');
    const taxAmount = money(line.taxAmount ?? 0, 'Line tax');
    const gross = unitPrice * quantity;
    if (!Number.isSafeInteger(gross) || discountAmount > gross || unitPrice === 0) {
      throw new ValidationError('Provide a positive price and a discount no greater than the line subtotal');
    }

    let substitution;
    if (line.substitution) {
      const productName = text(line.substitution.productName);
      if (!item.allowAlternatives || !productName) throw new ValidationError('Substitution is not permitted for this line');
      substitution = { productName, sizeName: text(line.substitution.sizeName), reason: text(line.substitution.reason, 1000) };
    }
    subtotalMinor += gross;
    discountMinor += discountAmount;
    taxMinor += taxAmount;
    // Staff may quote a product the catalogue does not list under their own
    // name; it is a naming of the requested line, not a substitution.
    const quotedName = substitution ? '' : text(line.quotedName, 200);
    const renamed = Boolean(quotedName) && quotedName.toLowerCase() !== String(item.name).trim().toLowerCase();
    lines.push({
      lineType: 'product', requestItem: item._id, productId: substitution || renamed ? undefined : item.product,
      productName: renamed ? quotedName : item.name, ...(renamed && { requestedName: item.name }), brand: item.brand, sizeName: item.size, packaging: item.packaging, unit: item.unit,
      quantity, unitPrice: major(unitPrice), discountAmount: major(discountAmount), taxAmount: major(taxAmount), substitution,
    });
  }

  if (!request.allowPartial && seen.size !== asked.size) throw new ValidationError('Buyer did not permit partial fulfilment');
  const shippingFee = money(body.shippingFee ?? 0, 'Delivery fee');
  const packagingFee = money(body.packagingFee ?? 0, 'Packaging fee');
  const deposit = money(body.depositAmount ?? 0, 'Deposit');
  const total = subtotalMinor - discountMinor + taxMinor + shippingFee + packagingFee;
  if (![subtotalMinor, taxMinor, total].every(Number.isSafeInteger) || total < minor(KORAPAY_MINIMUM)) {
    throw new ValidationError(`Quotation total must cover the ₦${KORAPAY_MINIMUM} KoraPay minimum`);
  }
  if (deposit > 0 && (deposit < minor(KORAPAY_MINIMUM) || total - deposit < minor(KORAPAY_MINIMUM))) {
    throw new ValidationError(`Deposit and remaining balance must each cover the ₦${KORAPAY_MINIMUM} KoraPay minimum`);
  }

  return {
    lines, subtotal: major(subtotalMinor), discountTotal: major(discountMinor), taxAmount: major(taxMinor),
    shippingFee: major(shippingFee), packagingFee: major(packagingFee), total: major(total),
    depositAmount: major(deposit), validUntil,
    estimatedDeliveryDate: body.estimatedDeliveryDate ? date(body.estimatedDeliveryDate, 'estimated delivery date') : undefined,
    terms: text(body.terms, 4000), paymentTerms: text(body.paymentTerms, 1000),
  };
}

function collectibleAmount(quote, amountPaid, installment = 'balance') {
  if (!['deposit', 'balance'].includes(installment)) throw new ValidationError('Select deposit or remaining balance');
  const balance = minor(quote.total) - minor(amountPaid);
  if (installment === 'deposit') {
    const deposit = minor(quote.depositAmount || 0);
    if (amountPaid > 0 || deposit <= 0 || deposit >= balance) throw new ConflictError('No approved deposit is available');
    return major(deposit);
  }
  if (balance < minor(KORAPAY_MINIMUM)) throw new ConflictError('No collectible balance remains');
  return major(balance);
}

/** Delivery-system rate for a business quote: the published zone fee for the
 *  customer's location at the quote subtotal (free threshold included). */
function deliveryRate(state, city, subtotal) {
  return calculateShipping(state || '', city || '', subtotal).fee;
}

function checkSourcing(lines, sourced, overrideReason, actorRole) {
  const sources = new Map(sourced.map(record => [String(record.itemId), record]));
  for (const line of lines) {
    const sourcing = sources.get(String(line.requestItem));
    const allocations = sourcing?.quotes.filter(quote => quote.allocatedQuantity > 0) ?? [];
    const alternativesMatch = allocations.every(quote =>
      (quote.alternativeName || '') === (line.substitution?.productName || '') &&
      (!quote.alternativeSizeName || quote.alternativeSizeName === line.substitution?.sizeName));
    if (!sourcing || !['available', 'partial'].includes(sourcing.status) ||
      sourcing.pricing.allocatedQuantity !== line.quantity || !allocations.length ||
      allocations.some(quote => !quote.verifiedAt || (quote.validUntil && new Date(quote.validUntil) <= new Date())) || !alternativesMatch) {
      throw new ConflictError(`Verify matching supplier allocations for ${line.productName} before issuing a quotation`);
    }
    const cost = minor(sourcing.pricing.landedCost);
    if (!Number.isSafeInteger(cost) || cost < 0) throw new ConflictError('Landed sourcing cost requires verification');
    const revenue = minor(line.unitPrice) * line.quantity - minor(line.discountAmount);
    const margin = revenue > 0 ? (revenue - cost) / revenue * 100 : -Infinity;
    if (revenue < cost || margin < (sourcing.minimumMarginPercent || 0)) {
      if (actorRole !== 'super_admin' || !overrideReason) throw new ConflictError(`Pricing for ${line.productName} requires an approved margin override`);
    }
  }
}

module.exports = { calculateQuote, collectibleAmount, checkSourcing, deliveryRate, minor, major, text };
