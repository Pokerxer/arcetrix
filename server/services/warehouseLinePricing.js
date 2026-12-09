// services/warehouseLinePricing.js
// Cost and selling price of ONE stock line (subProduct + size) at ONE warehouse.
//
// Cost comes from what this warehouse actually paid: the open lots
// (WarehouseBatch.unitCost, weighted by units still on hand) and the priced
// arrivals in the inventory ledger (InventoryMovement: PO receipts, opening
// stock imports, transfer arrivals) — the same records transferSourceCost.js
// prices transfers from, with fully returned transfers and foreign-currency
// POs left out.
// Selling price comes from what this warehouse actually sold for, reusing the
// Warehouse Profit analysis rows (POS, Sales orders and internal-sale transfers
// to other locations; net of refunds and returns; ex tax).
// Every query is scoped by tenant AND warehouse; nothing reads other locations.
const mongoose = require('mongoose');
const { isBaseCurrency } = require('../constants/currencies');
const { tenantCurrency } = require('../plugins/tenantCurrencyDefault');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { dropReturnedArrivals, purchaseCostFilter } = require('./transferSourceCost');
const { openLotCost } = require('./warehouseLotCost');

const SALES_DAYS = 30;
// Last sale looks back a year so slow lines still show what they last sold for.
// One profit-analysis run costs about the same for 30 or 365 days (~1.6 s).
const LAST_SALE_DAYS = 365;
const HISTORY_LIMIT = 20;
const lagosDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
});
const idOf = value => (value && value._id ? String(value._id) : value ? String(value) : '');
const positive = value => Number.isFinite(Number(value)) && Number(value) > 0;
const round2 = value => Math.round(value * 100) / 100;

/** Receipts without a purchase order are opening stock / bulk imports. */
function costSourceOf(movement) {
  if (movement.type === 'transfer_in') return 'transfer';
  return movement.relatedPurchaseOrder ? 'purchase' : 'opening';
}

// A populated PO that is missing (other tenant) or in a foreign currency is
// not a naira cost for this ledger; mirrors transferSourceCost.hasLocalReceiptCost.
const localCurrency = (movement, baseCode) => {
  const order = movement.relatedPurchaseOrder;
  return order === undefined || Boolean(order && isBaseCurrency(order.currency, baseCode));
};

function costHistory(movements, baseCode) {
  return movements
    .filter(movement => positive(movement.unitCost) && localCurrency(movement, baseCode))
    .map(movement => ({
      id: idOf(movement._id),
      source: costSourceOf(movement),
      unitCost: Number(movement.unitCost),
      quantity: Math.abs(Number(movement.quantity) || 0),
      reference: movement.reference || '',
      purchaseOrderId: idOf(movement.relatedPurchaseOrder) || null,
      date: movement.createdAt,
    }));
}

/** Units, net revenue (ex tax, after refunds/returns) and average unit price. */
function priceTotals(rows) {
  const units = rows.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
  const revenue = rows.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0);
  return {
    unitsSold: units,
    netRevenue: round2(revenue / 100),
    averagePrice: units > 0 ? round2(revenue / units / 100) : null,
  };
}

/**
 * Actual selling price from profit rows (revenue in minor units). Customers =
 * POS + Sales orders; transfers = internal sales to other locations (how a
 * distribution warehouse sells). Refunds and transfer returns net in, so a
 * returned sale drops out of the average.
 */
/** Newest positive sale among one line's events (net ex tax), or null. */
function lastSaleOf(lineEvents) {
  const lastSale = lineEvents
    .filter(event => (Number(event.quantity) || 0) > 0 && (Number(event.revenue) || 0) > 0)
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  return lastSale ? {
    unitPrice: round2(lastSale.revenue / lastSale.quantity / 100),
    quantity: lastSale.quantity,
    date: lastSale.date,
    reference: lastSale.reference || '',
    documentType: lastSale.documentType,
    documentId: lastSale.documentId || null,
    destination: lastSale.destination || null,
  } : null;
}

/** Lagos-day window ending today, LAST_SALE_DAYS long. */
function analysisWindow(now, days = LAST_SALE_DAYS) {
  const start = new Date(now.getTime() - (days - 1) * 86400000);
  return { start: lagosDay.format(start), end: lagosDay.format(now) };
}

/**
 * Totals cover the last SALES_DAYS (events on/after `since`, a Lagos day);
 * the last sale may be older (up to LAST_SALE_DAYS).
 */
function soldPrice(events, subProduct, size, since = null) {
  const all = events.filter(event => event.subproductId === subProduct && event.sizeId === size);
  const onOrAfter = event => {
    const date = new Date(event.date);
    return !Number.isNaN(date.getTime()) && lagosDay.format(date) >= since;
  };
  const line = since ? all.filter(onOrAfter) : all;
  return {
    days: SALES_DAYS,
    lastSaleDays: LAST_SALE_DAYS,
    ...priceTotals(line),
    customers: priceTotals(line.filter(event => event.channel === 'sale')),
    transfers: priceTotals(line.filter(event => event.channel === 'transfer')),
    lastSale: lastSaleOf(all),
  };
}

async function getWarehouseLinePricing(tenant, warehouse, { subProduct, size } = {}, deps = {}) {
  if (!mongoose.isValidObjectId(warehouse)) throw new NotFoundError('Warehouse not found');
  if (!mongoose.isValidObjectId(subProduct) || !mongoose.isValidObjectId(size)) {
    throw new ValidationError('subProduct and size are required');
  }
  const Warehouse = deps.Warehouse || require('../models/Warehouse');
  const WarehouseBatch = deps.WarehouseBatch || require('../models/WarehouseBatch');
  const InventoryMovement = deps.InventoryMovement || require('../models/InventoryMovement');
  const profitAnalysis = deps.getWarehouseProfitAnalysis ||
    require('./warehouseProfitAnalysis').getWarehouseProfitAnalysis;
  if (!await Warehouse.exists({ _id: warehouse, tenant })) throw new NotFoundError('Warehouse not found');

  const line = { tenant, warehouse, subProduct, size };
  const now = deps.now ? deps.now() : new Date();
  const totalsSince = analysisWindow(now, SALES_DAYS).start;
  const [batches, movements, analysis] = await Promise.all([
    WarehouseBatch.find({ ...line, quantity: { $gt: 0 } }).select('quantity unitCost').lean(),
    InventoryMovement.find({ ...line, ...purchaseCostFilter })
      .select('type unitCost quantity reference relatedPurchaseOrder createdAt')
      .populate({ path: 'relatedPurchaseOrder', match: { tenant }, select: 'currency' })
      .sort({ createdAt: -1 }).limit(HISTORY_LIMIT).lean(),
    profitAnalysis(tenant, warehouse, { ...analysisWindow(now), channel: 'all', view: 'workspace' }),
  ]);
  const arrivals = await dropReturnedArrivals(movements, tenant, warehouse, deps);
  const history = costHistory(arrivals, deps.baseCode || await tenantCurrency(tenant));
  return {
    cost: { ...openLotCost(batches), last: history[0] || null, history },
    sales: soldPrice(analysis.events || [], String(subProduct), String(size), totalsSince),
  };
}

module.exports = {
  getWarehouseLinePricing, openLotCost, costHistory, soldPrice, lastSaleOf, analysisWindow,
  SALES_DAYS, LAST_SALE_DAYS,
};
