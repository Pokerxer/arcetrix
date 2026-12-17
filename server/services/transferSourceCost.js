const mongoose = require('mongoose');
const { isBaseCurrency } = require('../constants/currencies');
const { tenantCurrency } = require('../plugins/tenantCurrencyDefault');
const { id } = require('./linkedReturns.helpers');

const positiveCost = value => Number.isFinite(value) && value > 0;

function transferLayerGap(layers, quantity) {
  const covered = layers.reduce((sum, layer) => sum + layer.quantity, 0);
  return Math.max(0, quantity - covered);
}

function needsSourceCost(layers, quantity) {
  return transferLayerGap(layers, quantity) > 1e-8 || layers.some(layer => !positiveCost(layer.unitCost));
}

function costLayersWithFallback(layers, quantity, unitCost) {
  if (!positiveCost(unitCost)) return layers;
  const resolved = layers.map(layer => positiveCost(layer.unitCost)
    ? layer : { ...layer, unitCost, estimated: true });
  const gap = transferLayerGap(layers, quantity);
  if (gap > 1e-8) resolved.push({ quantity: gap, unitCost, estimated: true });
  return resolved;
}

// Priced stock arrivals at a location: purchase receipts, and (since
// 2026-12-06) transfer arrivals, which carry the price the receiving location
// paid. Transfer arrivals are only priced for NGN transfers (stockTransferReceive).
const purchaseCostFilter = {
  type: { $in: ['received', 'transfer_in'] }, unitCost: { $gt: 0 },
  status: { $nin: ['pending', 'cancelled', 'rejected'] },
};

function costReceiptQuery(query, tenant, session) {
  return query.select('subProduct size createdAt unitCost relatedPurchaseOrder type reference')
    .populate({
      path: 'relatedPurchaseOrder', model: require('../models/PurchaseOrder'),
      match: { tenant }, select: 'currency', ...(session ? { options: { session } } : {}),
    });
}

function hasLocalReceiptCost(receipt, baseCode) {
  // Inventory-only receipts are carried in the warehouse ledger currency.
  // A populated purchase order lets us reject foreign costs and orphaned links.
  const order = receipt.relatedPurchaseOrder;
  return positiveCost(receipt.unitCost) && (order === undefined || Boolean(order && isBaseCurrency(order.currency, baseCode)));
}

// A transfer the receiver sent back in full never really arrived, so its price
// must not become the receiver's cost (user decision 2026-12-07). Partly
// returned transfers still count.
async function dropReturnedArrivals(receipts, tenant, warehouse, deps, session) {
  const numberOf = receipt => receipt.type === 'transfer_in' && /^Transfer /.test(receipt.reference || '')
    ? receipt.reference.slice('Transfer '.length) : null;
  const numbers = [...new Set(receipts.map(numberOf).filter(Boolean))];
  if (!numbers.length) return receipts;
  const StockTransfer = deps.StockTransfer || require('../models/StockTransfer');
  const query = StockTransfer.find({ tenant, destinationWarehouse: warehouse, transferNumber: { $in: numbers } })
    .select('transferNumber items.subProductId items.sizeId items.receivedQty items.transferredQty items.returnedQty');
  const transfers = await (session ? query.session(session) : query).lean();
  const returned = new Set();
  for (const transfer of transfers) {
    for (const item of transfer.items || []) {
      const arrived = item.receivedQty ?? item.transferredQty ?? 0;
      if (arrived > 0 && (item.returnedQty || 0) >= arrived) {
        returned.add(`${transfer.transferNumber}|${id(item.subProductId)}:${id(item.sizeId)}`);
      }
    }
  }
  return receipts.filter(receipt => {
    const number = numberOf(receipt);
    return !number || !returned.has(`${number}|${id(receipt.subProduct)}:${id(receipt.size)}`);
  });
}

async function receiptFallbackCost({ tenant, warehouse, subProduct, size }, session, deps) {
  const InventoryMovement = deps.InventoryMovement || require('../models/InventoryMovement');
  const inSession = query => session ? query.session(session) : query;
  const receipts = await inSession(costReceiptQuery(InventoryMovement.find({
    tenant, warehouse, subProduct, size, ...purchaseCostFilter,
  }).sort({ createdAt: -1, _id: -1 }), tenant, session)).lean();
  const kept = await dropReturnedArrivals(receipts, tenant, warehouse, deps, session);
  const baseCode = deps.baseCode || await tenantCurrency(tenant);
  const receipt = kept.find(r => hasLocalReceiptCost(r, baseCode));
  if (receipt) return receipt.unitCost;

  const Size = deps.Size || require('../models/Size');
  const variant = await inSession(Size.findOne({ _id: size, tenant, subproduct: subProduct }).select('costPrice')).lean();
  if (positiveCost(variant?.costPrice)) return variant.costPrice;
  const SubProduct = deps.SubProduct || require('../models/SubProduct');
  const listing = await inSession(SubProduct.findOne({ _id: subProduct, tenant }).select('costPrice')).lean();
  return listing?.costPrice;
}

async function historicalTransferCost(rows, tenant, warehouse, deps) {
  const baseCode = deps.baseCode || await tenantCurrency(tenant);
  const candidates = rows.filter(row => isBaseCurrency(row.currency, baseCode) && row.cost === null &&
    mongoose.isObjectIdOrHexString(row.subproductId) && mongoose.isObjectIdOrHexString(row.sizeId));
  if (!candidates.length) return undefined;

  const key = (subProduct, size) => `${id(subProduct)}:${id(size)}`;
  const history = new Map(candidates.map(row => [key(row.subproductId, row.sizeId), []]));
  const latest = candidates.reduce((time, row) => Math.max(time, Date.parse(row.date)), 0);
  const InventoryMovement = deps.InventoryMovement || require('../models/InventoryMovement');
  const receipts = await costReceiptQuery(InventoryMovement.find({
    tenant, warehouse, ...purchaseCostFilter,
    subProduct: { $in: [...new Set(candidates.map(row => row.subproductId))] },
    size: { $in: [...new Set(candidates.map(row => row.sizeId))] },
    createdAt: { $lte: new Date(latest) },
  }), tenant).lean();
  for (const receipt of await dropReturnedArrivals(receipts, tenant, warehouse, deps)) {
    const date = Date.parse(receipt.createdAt);
    if (Number.isFinite(date) && hasLocalReceiptCost(receipt, baseCode)) {
      history.get(key(receipt.subProduct, receipt.size))?.push({ date, cost: receipt.unitCost, id: id(receipt._id) });
    }
  }
  for (const series of history.values()) series.sort((a, b) => a.date - b.date || a.id.localeCompare(b.id));
  const asOfCost = (subProduct, size, when) => {
    const series = history.get(key(subProduct, size));
    if (!series?.length) return undefined;
    const asOf = Date.parse(when);
    let low = 0;
    let high = series.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (series[mid].date <= asOf) low = mid + 1;
      else high = mid;
    }
    return series[low - 1]?.cost;
  };
  // Last resort, as at dispatch (receiptFallbackCost): the variant's, then the
  // listing's cost price. Only looked up for lines no priced arrival covers.
  const listCost = await listedCosts(
    candidates.filter(row => !positiveCost(asOfCost(row.subproductId, row.sizeId, row.date))), tenant, deps);
  return (item, receiptDate) => asOfCost(item.subProductId, item.sizeId, receiptDate) ??
    listCost.get(key(item.subProductId, item.sizeId));
}

async function listedCosts(rows, tenant, deps) {
  const costs = new Map();
  if (!rows.length) return costs;
  const key = (subProduct, size) => `${id(subProduct)}:${id(size)}`;
  const Size = deps.Size || require('../models/Size');
  const SubProduct = deps.SubProduct || require('../models/SubProduct');
  const sizeIds = [...new Set(rows.map(row => String(row.sizeId)))];
  const listingIds = [...new Set(rows.map(row => String(row.subproductId)))];
  const [sizes, listings] = await Promise.all([
    Size.find({ _id: { $in: sizeIds }, tenant }).select('subproduct costPrice').lean(),
    SubProduct.find({ _id: { $in: listingIds }, tenant }).select('costPrice').lean(),
  ]);
  const sizeCost = new Map(sizes.map(size => [key(size.subproduct, size._id), size.costPrice]));
  const listingCost = new Map(listings.map(listing => [id(listing._id), listing.costPrice]));
  for (const row of rows) {
    const k = key(row.subproductId, row.sizeId);
    const cost = positiveCost(sizeCost.get(k)) ? sizeCost.get(k) : listingCost.get(id(row.subproductId));
    if (positiveCost(cost)) costs.set(k, cost);
  }
  return costs;
}

module.exports = { costLayersWithFallback, dropReturnedArrivals, historicalTransferCost, needsSourceCost, positiveCost, purchaseCostFilter, receiptFallbackCost };
