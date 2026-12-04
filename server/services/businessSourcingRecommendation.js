'use strict';

const packUnits = new Set(['pack', 'carton', 'case', 'crate']);
const singleUnits = new Set(['', 'unit', 'bottle', 'can', 'keg']);
const maximumOffers = 25;
const maximumPricingStates = 2_000_000;
const normalize = value => String(value || '').trim().toLowerCase().replace(/\s+/g, '');
const minor = amount => Math.round(amount * 100);
const positivePrice = value => Number.isFinite(value) && value > 0 && value <= 10_000_000_000;
const requestedUnit = item => normalize(item.unit).replace(/s$/, '');
const requestedPack = item => packUnits.has(requestedUnit(item));
const containerFromSize = size => normalize(size).match(/^(can|bottle|keg)-?\d/)?.[1];
const packCount = item => Number(normalize(item.packaging)
  .match(/^(?:(?:pack|case|carton|crate)(?:of|-)?|x)?(\d+)(?:per(?:pack|case|carton|crate))?$/)?.[1]) || null;

function requestedPackSize(item) {
  return requestedPack(item) ? packCount(item) : 1;
}

function volume(value) {
  const match = normalize(value).match(/^(?:(?:can|bottle|keg)-?)?(\d+(?:\.\d+)?)(ml|cl|litres?|liters?|l)$/);
  return match && Number(match[1]) * (match[2] === 'ml' ? 1 : match[2] === 'cl' ? 10 : 1000);
}

function requestedContainerUnit(item) {
  const requested = requestedUnit(item);
  // Intake noise (OCR prices, free-text) can leave a unit outside the pack and
  // single vocabularies, which would brick marketplace matching for the whole
  // line. Treat those as plain single units; quantity still bounds allocation.
  const unit = packUnits.has(requested) || singleUnits.has(requested) ? requested : 'unit';
  // Older catalogue selections assigned "bottle" even for named can and keg sizes.
  const namedContainer = containerFromSize(item.size);
  return item.product && unit === 'bottle' && !normalize(item.packaging) && namedContainer
    ? namedContainer : unit;
}

function requestedUnits(item, size) {
  const packaging = normalize(item.packaging);
  const sizeName = normalize(item.size);
  const unit = requestedContainerUnit(item);
  const variant = normalize(size.sizeName || size.displayName);
  const actualVolume = size.volumeMl || volume(variant);
  if (sizeName && ![variant, normalize(size.displayName)].includes(sizeName) &&
      !(volume(sizeName) && actualVolume === volume(sizeName))) return 0;
  if (packUnits.has(unit)) {
    const count = packCount(item);
    if (packaging && !count && packaging !== unit) return 0;
    if (item.sourcingPackSize != null) return item.sourcingPackSize;
    const units = size.unitsPerPack;
    return Number.isInteger(units) && units > 1 && (!count || count === units) ? units : 0;
  }
  const listingPackaging = normalize(size.packagingType);
  const outerPack = /^(?:pack|case|carton|crate)(?:-\d+)?$/.test(listingPackaging);
  const namedListingContainer = containerFromSize(variant) || containerFromSize(size.displayName);
  const container = (!outerPack && listingPackaging) || namedListingContainer;
  if (!singleUnits.has(unit) || (packaging && ![unit, container, listingPackaging].includes(packaging))) return 0;
  if (['can', 'keg', 'bottle'].includes(unit) && container && !container.includes(unit)) return 0;
  return 1;
}

function marketplaceRates(item, size, warehouse) {
  const units = requestedUnits(item, size);
  if (!units || !positivePrice(size.platformCostPrice * units) || !positivePrice(size.finalPrice * units)) return null;
  const stock = Math.floor(Math.min(warehouse.availableStock, size.maxOrderQuantity > 0 ? size.maxOrderQuantity : Infinity) / units);
  const minimum = Math.max(1, Math.ceil((size.minOrderQuantity || 1) / units));
  if (!(stock >= minimum)) return null;
  const packThreshold = size.packThreshold > 0 && positivePrice(size.packPlatformCostPrice * units) && positivePrice(size.packUnitPrice * units)
    ? Math.ceil(size.packThreshold / units) : Infinity;
  const standard = { cost: minor(size.platformCostPrice) * units, price: minor(size.finalPrice) * units };
  const pack = packThreshold <= stock
    ? { cost: minor(size.packPlatformCostPrice) * units, price: minor(size.packUnitPrice) * units }
    : null;
  return { stock, units, minimum, packThreshold, standard, pack };
}

function rateAt(rates, quantity) {
  return rates.pack && quantity >= rates.packThreshold ? rates.pack : rates.standard;
}

function minimumCostAllocation(candidates, quantity) {
  if (candidates.length === 1) {
    const assigned = Math.min(candidates[0].stock, quantity);
    return [assigned >= candidates[0].minimum ? assigned : 0];
  }
  if (candidates.every(candidate => !candidate.pack && candidate.minimum === 1)) {
    const ranked = candidates.map((candidate, index) => ({ ...candidate, index }))
      .sort((a, b) => a.standard.cost - b.standard.cost || b.stock - a.stock);
    const allocations = candidates.map(() => 0);
    let remaining = quantity;
    for (const candidate of ranked) {
      const assigned = Math.min(remaining, candidate.stock);
      allocations[candidate.index] = assigned;
      remaining -= assigned;
      if (!remaining) break;
    }
    return allocations;
  }
  if (candidates.length * quantity > maximumPricingStates) return null;
  let previous = new Float64Array(quantity + 1).fill(Infinity);
  previous[0] = 0;
  const choices = [];
  const queue = new Int32Array(quantity + 1);
  for (const rates of candidates) {
    const next = previous.slice();
    const chosen = new Int32Array(quantity + 1);
    const tiers = [[rates.minimum, Math.min(rates.stock, rates.packThreshold - 1), rates.standard]];
    if (rates.pack) tiers.push([Math.max(rates.minimum, rates.packThreshold), rates.stock, rates.pack]);
    for (const [min, max, rate] of tiers) {
      if (min > max || min > quantity) continue;
      let head = 0;
      let tail = 0;
      // For a fixed tier, each prior quantity contributes a line with the
      // same slope. Track the cheapest eligible intercept in a sliding window.
      const intercept = index => previous[index] - index * rate.cost;
      for (let total = min; total <= quantity; total++) {
        while (head < tail && queue[head] < total - max) head++;
        const index = total - min;
        if (Number.isFinite(previous[index])) {
          while (head < tail && intercept(queue[tail - 1]) > intercept(index)) tail--;
          queue[tail++] = index;
        }
        if (head === tail) continue;
        const assigned = total - queue[head];
        const cost = previous[queue[head]] + assigned * rate.cost;
        if (Number.isSafeInteger(cost) && cost < next[total]) {
          next[total] = cost;
          chosen[total] = assigned;
        }
      }
    }
    choices.push(chosen);
    previous = next;
  }
  let remaining = quantity;
  while (remaining > 0 && !Number.isFinite(previous[remaining])) remaining--;
  const allocations = choices.map(() => 0);
  for (let index = choices.length - 1; index >= 0; index--) {
    allocations[index] = choices[index][remaining];
    remaining -= allocations[index];
  }
  return allocations;
}

function recommendMarketplaceSourcing(item, offers, now = new Date()) {
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100_000) return null;
  const variants = new Set();
  const candidates = offers.flatMap(offer => offer.sizes.flatMap(size =>
    size.warehouses.flatMap(warehouse => {
      const rates = marketplaceRates(item, size, warehouse);
      if (!rates) return [];
      const variant = size.volumeMl || volume(size.sizeName || size.displayName) || normalize(size.sizeName || size.displayName);
      variants.add(JSON.stringify([variant, normalize(size.optionName), rates.units]));
      return [{ ...rates, packSize: item.sourcingPackSize ?? (size.unitsPerPack || 1), tenantId: offer.tenantId, subProductId: offer.subProductId, sizeId: size.sizeId, warehouseId: warehouse.warehouseId }];
    })
  ));
  if (!candidates.length || variants.size !== 1) return null;
  const allocations = minimumCostAllocation(candidates, item.quantity);
  if (!allocations) return null;
  let total = 0;
  let retail = 0;
  let cost = 0;
  const quotes = candidates.flatMap((candidate, index) => {
    const allocatedQuantity = allocations[index];
    if (!allocatedQuantity) return [];
    const { tenantId, subProductId, sizeId, warehouseId, stock } = candidate;
    const rate = rateAt(candidate, allocatedQuantity);
    total += allocatedQuantity;
    retail += rate.price * allocatedQuantity;
    cost += rate.cost * allocatedQuantity;
    return [{
      tenantId, subProductId, sizeId, warehouseId, allocatedQuantity, availableQuantity: stock,
      unitCost: rate.cost / 100, verifiedAt: now, marketplaceAutomatic: true,
      unitsPerRequested: candidate.units, packSize: candidate.packSize,
    }];
  });
  if (!quotes.length || quotes.length > maximumOffers || !Number.isSafeInteger(retail) || !Number.isSafeInteger(cost)) return null;
  return {
    quotes, allocatedQuantity: total, status: total === item.quantity ? 'available' : 'partial',
    procurementCost: cost / 100,
    unitsPerRequested: quotes[0].unitsPerRequested,
    proposedUnitPrice: Math.ceil(retail / total) / 100,
  };
}

function catalogueSourceMatch(item, product) {
  const normalizeName = name => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const same = item.product
    ? String(item.product) === String(product._id)
    : normalizeName(item.name) === normalizeName(product.name);
  if (same) return { alternativeName: '' };
  return item.allowAlternatives && product.name?.length <= 180 ? { alternativeName: product.name } : null;
}

function catalogueVariantMatch(item, product, size) {
  const match = catalogueSourceMatch(item, product);
  if (!match) return null;
  const matchesRequested = requestedUnits(item, size);
  if (!matchesRequested && !item.allowAlternatives) return null;
  const terms = matchesRequested ? item : { ...item, size: '', unit: requestedContainerUnit(item) };
  if (!requestedUnits(terms, size)) return null;
  const alternative = match.alternativeName || (!matchesRequested && product.name);
  if (alternative && alternative.length > 180) return null;
  return {
    terms,
    fields: {
      productId: product._id,
      alternativeName: alternative || '',
      alternativeSizeName: alternative ? String(size.displayName || size.sizeName || '').trim().slice(0, 300) : '',
    },
  };
}

function marketplaceLineOptions(item, offers, now = new Date(), product) {
  return offers.flatMap(offer => offer.sizes.flatMap(size => {
    const selection = product ? catalogueVariantMatch(item, product, size) : { terms: item, fields: {} };
    if (!selection) return [];
    return size.warehouses.flatMap(warehouse => {
      const recommendation = recommendMarketplaceSourcing(selection.terms, [{
        ...offer, sizes: [{ ...size, warehouses: [warehouse] }],
      }], now);
      if (!recommendation) return [];
      return [{
        ...recommendation,
        quotes: recommendation.quotes.map(quote => ({ ...quote, ...selection.fields })),
        tenantName: offer.tenantName, sizeName: size.displayName, packagingType: size.packagingType,
        warehouseName: warehouse.warehouseName || `Warehouse ${String(warehouse.warehouseId).slice(-6)}`,
      }];
    });
  }));
}

module.exports = { recommendMarketplaceSourcing, marketplaceLineOptions, catalogueSourceMatch, catalogueVariantMatch, requestedPack, requestedPackSize, marketplaceRates, rateAt };
