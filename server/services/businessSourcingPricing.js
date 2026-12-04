'use strict';

const { ValidationError, ForbiddenError } = require('../utils/errors');

const MAX_MONEY = 10_000_000_000;

function minorUnits(value = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
    throw new ValidationError('Enter a valid non-negative amount in naira');
  }
  const scaled = value * 100;
  if (Math.abs(scaled - Math.round(scaled)) > 0.0001) {
    throw new ValidationError('Naira amounts support up to two decimal places');
  }
  return Math.round(scaled);
}

function rate(value = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new ValidationError('Percentages must be between 0 and 100');
  }
  return value;
}

function percent(amount, denominator) {
  return denominator ? Math.round(amount * 10000 / denominator) / 100 : null;
}

function checkAllocation(item, { status, quotes }, now = new Date()) {
  const assigned = quotes.filter(quote => quote.allocatedQuantity > 0);
  const total = assigned.reduce((sum, quote) => sum + quote.allocatedQuantity, 0);
  if (total > item.quantity) throw new ValidationError('Allocated quantity cannot exceed requested quantity');
  for (const quote of assigned) {
    if (quote.allocatedQuantity > quote.availableQuantity) {
      throw new ValidationError('Allocations cannot exceed the available quantity');
    }
    if (quote.minimumQuantity && quote.allocatedQuantity < quote.minimumQuantity) {
      throw new ValidationError('Supplier allocation is below the quoted minimum quantity');
    }
    const confirmed = quote.verifiedAt && new Date(quote.verifiedAt);
    if (!confirmed || !Number.isFinite(confirmed.getTime()) || confirmed > now) {
      throw new ValidationError('Record when you confirm availability before allocating stock');
    }
    if (quote.validUntil && new Date(quote.validUntil) <= now) {
      throw new ValidationError('Expired supplier offers cannot be allocated');
    }
    if (quote.alternativeName && !item.allowAlternatives) {
      throw new ValidationError('The customer did not allow alternatives for this item');
    }
  }
  if (status === 'available' && total !== item.quantity) {
    throw new ValidationError('Allocate the full requested quantity to mark this item available');
  }
  if (status === 'partial' && (total <= 0 || total >= item.quantity)) {
    throw new ValidationError('Allocate part of the requested quantity to mark this item partially available');
  }
  if (status === 'unavailable' && total) {
    throw new ValidationError('Remove allocations before marking this item unavailable');
  }
}

function meetsMargin(net, cost, minimum) {
  return net > 0 && net >= cost && (net - cost) * 100 >= net * minimum;
}

function minimumUnitPrice(quantity, cost, discountRate, minimumMargin) {
  if (!quantity || discountRate === 100) return null;
  const meetsTarget = unit => {
    const gross = unit * quantity;
    return meetsMargin(gross - Math.round(gross * discountRate / 100), cost, minimumMargin);
  };
  let high = Math.min(MAX_MONEY * 100, Math.floor(Number.MAX_SAFE_INTEGER / quantity));
  if (!meetsTarget(high)) return null;
  let low = 0;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (meetsTarget(middle)) high = middle;
    else low = middle + 1;
  }
  return low / 100;
}

function sourcingSellingPrice(input) {
  const markup = input.sellingMarkupPercent;
  if (markup == null) return input.proposedUnitPrice;
  if (typeof markup !== 'number' || !Number.isFinite(markup) || markup < 0) {
    throw new ValidationError('Enter a valid non-negative selling markup');
  }
  const assigned = input.quotes.filter(quote => quote.allocatedQuantity > 0);
  const quantity = assigned.reduce((sum, quote) => sum + quote.allocatedQuantity, 0);
  const units = assigned.find(quote => quote.unitsPerRequested)?.unitsPerRequested || input.manualPackSize || 1;
  if (assigned.some(quote => quote.unitsPerRequested && quote.unitsPerRequested !== units)) {
    throw new ValidationError('Use the same pack size across all allocations for this line');
  }
  if (!quantity && !(input.manualUnitCost >= 0 && input.manualUnitCost != null)) {
    throw new ValidationError('Enter a manual cost or select a vendor before applying markup');
  }
  const cost = quantity
    ? assigned.reduce((sum, quote) => sum + minorUnits(quote.unitCost) * quote.allocatedQuantity, 0) / (quantity * units)
    : minorUnits(input.manualUnitCost);
  const price = Math.round(cost * (1 + markup / 100) + 1e-9) * units / 100;
  minorUnits(price);
  return price;
}

function calculateSourcing(input) {
  const proposals = input.quotes.map(quote => ({
    ...quote,
    cost: minorUnits(quote.unitCost),
    transport: minorUnits(quote.transportCost),
  }));
  const allocations = proposals.filter(quote => quote.allocatedQuantity > 0);
  const allocatedQuantity = allocations.reduce((sum, quote) => sum + quote.allocatedQuantity, 0);
  const procurementCost = allocations.reduce((sum, quote) => sum + quote.allocatedQuantity * quote.cost, 0);
  const transportationCost = allocations.reduce((sum, quote) => sum + quote.transport, 0);
  const packagingCost = minorUnits(input.packagingCost);
  const handlingCost = minorUnits(input.handlingCost);
  const processingCost = minorUnits(input.processingCost);
  const grossRevenue = allocatedQuantity * minorUnits(input.proposedUnitPrice);
  const discountRate = rate(input.discountPercent);
  const discount = Math.round(grossRevenue * discountRate / 100);
  const netRevenue = grossRevenue - discount;
  const landedCost = procurementCost + transportationCost + packagingCost + handlingCost + processingCost;
  if (!Number.isSafeInteger(landedCost) || !Number.isSafeInteger(grossRevenue)) {
    throw new ValidationError('The quoted total exceeds supported limits');
  }
  const grossProfit = netRevenue - landedCost;
  const grossMarginPercent = percent(grossProfit, netRevenue);
  const minimumMarginPercent = rate(input.minimumMarginPercent);
  const belowMinimum = allocatedQuantity > 0 && !meetsMargin(netRevenue, landedCost, minimumMarginPercent);
  return {
    allocatedQuantity,
    procurementCost: procurementCost / 100,
    transportationCost: transportationCost / 100,
    landedCost: landedCost / 100,
    grossRevenue: grossRevenue / 100,
    discount: discount / 100,
    netRevenue: netRevenue / 100,
    grossProfit: grossProfit / 100,
    grossMarginPercent,
    markupPercent: percent(grossProfit, landedCost),
    belowMinimum,
    minimumUnitPrice: minimumUnitPrice(allocatedQuantity, landedCost, discountRate, minimumMarginPercent),
  };
}

function priceSourcing(input, allowOverride = false) {
  const pricing = calculateSourcing(input);
  if (pricing.belowMinimum && !(allowOverride && input.overrideReason?.trim())) {
    throw new ForbiddenError('A super-admin must provide a pricing override reason for a below-margin proposal');
  }
  return pricing;
}

module.exports = { checkAllocation, calculateSourcing, priceSourcing, sourcingSellingPrice };
