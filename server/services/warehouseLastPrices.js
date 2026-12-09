// services/warehouseLastPrices.js
// LAST cost and LAST sale price of every stock line at ONE warehouse, batched
// (one query set per warehouse, never one per line) for the stock grid cards.
//
// Last cost = the newest priced arrival here (PO receipt, opening stock or
// transfer in) under the same rules as the drawer's cost history
// (warehouseLinePricing.costHistory): purchaseCostFilter, fully returned
// transfers dropped, foreign-currency or other-tenant POs dropped.
// Last sale = the newest sale here (customer sale or internal-sale transfer),
// net ex tax, from ONE Warehouse Profit analysis run over LAST_SALE_DAYS.
// Every query is scoped by tenant AND warehouse.
const mongoose = require('mongoose');
const { NotFoundError } = require('../utils/errors');
const { dropReturnedArrivals, purchaseCostFilter } = require('./transferSourceCost');
const { costHistory, lastSaleOf, analysisWindow, LAST_SALE_DAYS } = require('./warehouseLinePricing');

// Arrivals kept per line so the newest VALID one survives dropped arrivals.
const ARRIVALS_PER_LINE = 5;
const objectId = value => new mongoose.Types.ObjectId(String(value));
const idOf = value => (value && value._id ? String(value._id) : value ? String(value) : '');
const lineKey = (subProduct, size) => `${idOf(subProduct)}|${idOf(size)}`;

/** Newest valid arrival per line → Map('sp|sz' → CostHistoryEntry). */
function pickLastCosts(arrivals, baseCode) {
  const last = new Map();
  for (const entry of costHistory(arrivals, baseCode)) {
    const source = arrivals.find(arrival => idOf(arrival._id) === entry.id);
    const key = lineKey(source.subProduct, source.size);
    const current = last.get(key);
    if (!current || new Date(entry.date) > new Date(current.date)) last.set(key, entry);
  }
  return last;
}

async function lastCostsByLine(tenant, warehouse, deps = {}) {
  if (!mongoose.isValidObjectId(tenant) || !mongoose.isValidObjectId(warehouse)) return new Map();
  const InventoryMovement = deps.InventoryMovement || require('../models/InventoryMovement');
  const PurchaseOrder = deps.PurchaseOrder || require('../models/PurchaseOrder');
  const groups = await InventoryMovement.aggregate([
    { $match: { tenant: objectId(tenant), warehouse: objectId(warehouse), ...purchaseCostFilter } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: {
      _id: { subProduct: '$subProduct', size: '$size' },
      arrivals: { $push: {
        _id: '$_id', type: '$type', unitCost: '$unitCost', quantity: '$quantity', reference: '$reference',
        relatedPurchaseOrder: '$relatedPurchaseOrder', createdAt: '$createdAt',
        subProduct: '$subProduct', size: '$size',
      } },
    } },
    { $project: { arrivals: { $slice: ['$arrivals', ARRIVALS_PER_LINE] } } },
  ]);
  const arrivals = groups.flatMap(group => group.arrivals);
  const poIds = [...new Set(arrivals.map(a => idOf(a.relatedPurchaseOrder)).filter(Boolean))];
  const orders = poIds.length
    ? await PurchaseOrder.find({ _id: { $in: poIds }, tenant }).select('currency').lean()
    : [];
  const byId = new Map(orders.map(order => [idOf(order._id), order]));
  // Same shape as a populate with match:{tenant}: no PO → undefined; a PO of
  // another tenant (or deleted) → null, which costHistory drops.
  const shaped = arrivals.map(arrival => ({
    ...arrival,
    relatedPurchaseOrder: arrival.relatedPurchaseOrder
      ? byId.get(idOf(arrival.relatedPurchaseOrder)) || null
      : undefined,
  }));
  return pickLastCosts(await dropReturnedArrivals(shaped, tenant, warehouse, deps),
    deps.baseCode || await require('../plugins/tenantCurrencyDefault').tenantCurrency(tenant));
}

/** Newest sale per line → { days, lines: { 'sp|sz': lastSale } }. */
function lastSalesFromEvents(events) {
  const byLine = new Map();
  for (const event of events) {
    const key = `${event.subproductId}|${event.sizeId}`;
    if (!byLine.has(key)) byLine.set(key, []);
    byLine.get(key).push(event);
  }
  const lines = {};
  for (const [key, lineEvents] of byLine) {
    const sale = lastSaleOf(lineEvents);
    if (sale) lines[key] = sale;
  }
  return { days: LAST_SALE_DAYS, lines };
}

async function getWarehouseLastSales(tenant, warehouse, deps = {}) {
  if (!mongoose.isValidObjectId(warehouse)) throw new NotFoundError('Warehouse not found');
  const Warehouse = deps.Warehouse || require('../models/Warehouse');
  const profitAnalysis = deps.getWarehouseProfitAnalysis ||
    require('./warehouseProfitAnalysis').getWarehouseProfitAnalysis;
  if (!await Warehouse.exists({ _id: warehouse, tenant })) throw new NotFoundError('Warehouse not found');
  const analysis = await profitAnalysis(tenant, warehouse, {
    ...analysisWindow(deps.now ? deps.now() : new Date()), channel: 'all', view: 'workspace',
  });
  return lastSalesFromEvents(analysis.events || []);
}

module.exports = { lastCostsByLine, pickLastCosts, lastSalesFromEvents, getWarehouseLastSales, lineKey };
