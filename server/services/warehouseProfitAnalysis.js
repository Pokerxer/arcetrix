const mongoose = require('mongoose');
const { id } = require('./linkedReturns.helpers');
const { transferProfitRows, posProfitRows } = require('./warehouseProfitRows');
const { salesOrderProfitRows } = require('./warehouseProfitSales');
const { dateLinkedPOSReturns } = require('./warehouseProfitReturnDates');
const { withWarehouseProfitTaxonomy } = require('./warehouseProfitTaxonomy');
const { historicalTransferCost } = require('./transferSourceCost');
const { NotFoundError, ValidationError } = require('../utils/errors');

const channels = ['all', 'sale', 'transfer'];
const groups = ['day', 'product', 'destination', 'source'];
const currencies = ['NGN', 'USD', 'EUR', 'GBP'];
const lagosDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' });

function dateBoundary(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError('Choose valid start and end dates');
  }
  const date = new Date(value + 'T00:00:00+01:00');
  if (!Number.isFinite(date.getTime()) || lagosDate.format(date) !== value) {
    throw new ValidationError('Choose valid start and end dates');
  }
  return date;
}

function summarizeProfit(rows) {
  let cost = 0;
  let revenue = 0;
  let knownRevenue = 0;
  let quantity = 0;
  let missingCost = 0;
  let taxCharged = 0;
  let taxOnReturns = 0;
  for (const row of rows) {
    revenue += row.revenue;
    quantity += row.quantity;
    taxCharged += Math.max(0, row.tax || 0);
    taxOnReturns += Math.max(0, -(row.tax || 0));
    if (row.cost === null) missingCost++;
    else {
      cost += row.cost;
      knownRevenue += row.revenue;
    }
  }
  const hasCost = !rows.length || rows.length > missingCost;
  return {
    revenue, quantity, missingCost, taxCharged, taxOnReturns, tax: taxCharged - taxOnReturns,
    cost: hasCost ? cost : null,
    profit: hasCost ? knownRevenue - cost : null,
    margin: hasCost && knownRevenue > 0 ? (knownRevenue - cost) / knownRevenue : null,
  };
}

function selectScope(rows, { start, end, channel, currency }) {
  return rows.filter(row => {
    const date = new Date(row.date);
    return date >= start && date < end && row.currency === currency &&
      (channel === 'all' || row.channel === channel);
  });
}

function applySearch(rows, search) {
  if (!search) return rows;
  return rows.filter(row => [
    row.product, row.variant, row.sku, row.reference, row.destination,
    row.taxonomy?.categoryName, row.taxonomy?.subcategoryName, row.taxonomy?.brandName,
  ].some(value => typeof value === 'string' && value.toLowerCase().includes(search)));
}

function reportRows(rows, { start, end, channel, currency, search, group, page }) {
  return paginateReportRows(applySearch(selectScope(rows, { start, end, channel, currency }), search), group, page);
}

function paginateReportRows(matched, group, page) {
  const byGroup = new Map();
  for (const row of matched) {
    let key = row.channel;
    let label = row.channel === 'sale' ? 'Customer sales' : 'Warehouse transfers';
    if (group === 'day') key = label = lagosDate.format(new Date(row.date));
    if (group === 'product') {
      label = [row.product, row.variant].filter(Boolean).join(' · ');
      key = JSON.stringify([row.productId || row.subproductId || row.product, row.sizeId || row.variant]);
    }
    if (group === 'destination') {
      label = row.destination || (row.channel === 'sale' ? 'Customer sales' : 'Warehouse unavailable');
      key = row.destinationId || row.channel;
    }
    if (!byGroup.has(key)) byGroup.set(key, { label, rows: [] });
    byGroup.get(key).rows.push(row);
  }
  const summaries = [...byGroup.entries()].map(([key, { label, rows: entries }]) => ({
    key, label, ...summarizeProfit(entries),
    salesProfit: summarizeProfit(entries.filter(row => row.channel === 'sale')).profit,
    transferProfit: summarizeProfit(entries.filter(row => row.channel === 'transfer')).profit,
  }));
  summaries.sort(group === 'day'
    ? (a, b) => a.label.localeCompare(b.label)
    : (a, b) => (b.profit ?? -Infinity) - (a.profit ?? -Infinity) || a.label.localeCompare(b.label));
  matched.sort((a, b) => new Date(b.date) - new Date(a.date));
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(matched.length / pageSize));
  const currentPage = Math.min(page, pages);
  return {
    total: summarizeProfit(matched),
    sales: summarizeProfit(matched.filter(row => row.channel === 'sale')),
    transfers: summarizeProfit(matched.filter(row => row.channel === 'transfer')),
    groups: summaries,
    rows: matched.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    page: currentPage, pages, count: matched.length,
  };
}

async function getWarehouseProfitAnalysis(tenant, warehouse, params, deps = {}) {
  if (!mongoose.isValidObjectId(warehouse)) throw new NotFoundError('Warehouse not found');
  const start = dateBoundary(params.start);
  const end = dateBoundary(params.end);
  if (end < start) throw new ValidationError('End date must be on or after start date');
  end.setUTCDate(end.getUTCDate() + 1);
  const { channel = 'all', group = 'day', currency = 'NGN', search = '' } = params;
  if (!channels.includes(channel) || !groups.includes(group) || !currencies.includes(currency) ||
      typeof search !== 'string' || search.length > 150) throw new ValidationError('Invalid analysis filter');
  const page = Math.max(1, parseInt(params.page, 10) || 1);
  const Warehouse = deps.Warehouse || require('../models/Warehouse');
  if (!await Warehouse.exists({ _id: warehouse, tenant })) throw new NotFoundError('Warehouse not found');

  const range = { $gte: start, $lt: end };
  const [sales, transfers] = await Promise.all([
    channel === 'transfer' ? [] : loadCustomerRows(tenant, warehouse, range, deps),
    channel === 'sale' ? [] : loadTransferRows(tenant, warehouse, range, deps),
  ]);
  const scoped = selectScope([...sales, ...transfers], { start, end, channel, currency });
  if (params.view === 'workspace' && scoped.length > 100000) {
    throw new ValidationError('This period contains more than 100,000 entries. Choose a shorter date range.');
  }
  const events = applySearch(await withWarehouseProfitTaxonomy(scoped, tenant, deps), search.trim().toLowerCase());
  if (params.view !== 'workspace') return paginateReportRows(events, group, page);
  return { events };
}

async function loadTransferRows(tenant, warehouse, range, deps) {
  const StockTransfer = deps.StockTransfer || require('../models/StockTransfer');
  const docs = await StockTransfer.find({
    tenant, sourceWarehouse: warehouse, internalSale: { $ne: false },
    $or: [{ 'receipts.receivedAt': range }, { 'returns.returnedAt': range }, { completedDate: range }],
  }).select('transferNumber destinationWarehouse items receipts returns currency internalSale completedDate dispatchedAt profitReceipts')
    .populate({ path: 'destinationWarehouse', match: { tenant }, select: 'name' }).lean();
  const rows = docs.flatMap(doc => transferProfitRows(doc, doc.destinationWarehouse?.name));
  const historicalCost = await historicalTransferCost(rows, tenant, warehouse, deps);
  return historicalCost
    ? docs.flatMap(doc => transferProfitRows(doc, doc.destinationWarehouse?.name, historicalCost))
    : rows;
}

async function loadCustomerRows(tenant, warehouse, range, deps) {
  const Order = deps.Order || require('../models/Order');
  const SalesOrder = deps.SalesOrder || require('../models/SalesOrder');
  const InventoryMovement = deps.InventoryMovement || require('../models/InventoryMovement');
  const returns = deps.linkedReturns || require('./linkedReturns.service');
  const orderScope = {
    source: 'pos', paymentStatus: { $in: ['paid', 'partially_refunded', 'refunded'] }, isVoided: { $ne: true },
  };
  const locationScope = { $or: [
    { items: { $elemMatch: { tenant, warehouse } } }, { tenant, posWarehouse: warehouse },
  ] };
  const salesFields = 'tenant soNumber currency items fulfillments convertedFrom couponDiscount pricelistCartDiscount loyaltyRedeemed paymentMethod confirmedAt customerSnapshot relatedInvoice';
  const movementScope = { tenant, referenceType: 'return', type: 'return' };
  const loadPOS = (...conditions) => Order.find({ ...orderScope, $and: conditions })
    .select('tenant items refunds salesReturns linkedSalesOrder currency receiptNumber orderNumber status isVoided paymentStatus placedAt createdAt totalAmount tipAmount roundingAmount venueBillSnapshot posWarehouse posStaff posSessionId paymentMethod paymentDetails')
    .populate({ path: 'posStaff', match: { tenant }, select: 'firstName lastName posName' })
    .populate({ path: 'posSessionId', match: { tenant }, select: 'terminalType openedAt' })
    .populate('items.product', 'name').populate('items.size', 'displayName size sku')
    // Retain the recorded listing ID even when the listing cannot be populated.
    // Linked returns use this ID before the event taxonomy adds scoped names.
    .lean();
  const [orders, returned, manual] = await Promise.all([
    loadPOS(locationScope, { $or: [
      { placedAt: range }, { createdAt: range }, { 'refunds.refundedAt': range },
      { 'salesReturns.returnedAt': range }, { linkedSalesOrder: { $ne: null }, updatedAt: range },
    ] }),
    InventoryMovement.find({ ...movementScope, relatedSalesOrder: { $ne: null }, performedAt: range })
      .select('relatedSalesOrder').lean(),
    SalesOrder.find({ tenant, docType: 'order', fulfillments: { $elemMatch: { warehouseId: warehouse, at: range } } })
      .select(salesFields).lean(),
  ]);
  const returnIds = [...new Set(returned.map(row => id(row.relatedSalesOrder)).filter(Boolean))];
  const manualIds = new Set(manual.map(order => id(order._id)));
  const remainingIds = returnIds.filter(key => !manualIds.has(key));
  if (remainingIds.length) manual.push(...await SalesOrder.find({
    tenant, _id: { $in: remainingIds }, 'fulfillments.warehouseId': warehouse,
  }).select(salesFields).lean());

  const orderIds = manual.flatMap(order => [order._id, order.convertedFrom].filter(Boolean));
  const relatedIds = [...new Set([...returnIds, ...orders.map(order => id(order.linkedSalesOrder)).filter(Boolean)])];
  // Linked returns allocate across a Sales order's receipts, including those
  // fulfilled at another location. Read those siblings for attribution only.
  const linkedPOS = relatedIds.length ? await loadPOS({
    tenant, linkedSalesOrder: { $in: relatedIds },
    _id: { $nin: orders.map(order => order._id) },
  }) : [];
  const posOrders = [...orders, ...linkedPOS];
  const [projected, receipts, movements] = await Promise.all([
    returns.projectPOSReturns(posOrders, tenant),
    orderIds.length ? Order.find({ tenant, source: 'pos', linkedSalesOrder: { $in: orderIds } })
      .select('receiptNumber').lean() : [],
    relatedIds.length ? InventoryMovement.find({
      ...movementScope, relatedSalesOrder: { $in: relatedIds },
    }).select('relatedSalesOrder relatedSalesOrderLine subProduct size quantity performedAt')
      .sort({ performedAt: 1, _id: 1 }).lean() : [],
  ]);
  const posNumbers = new Set(receipts.map(receipt => receipt.receiptNumber).filter(Boolean));
  const byOrder = new Map();
  for (const movement of movements) {
    const key = id(movement.relatedSalesOrder);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push({ ...movement, date: movement.performedAt });
  }
  return [
    ...dateLinkedPOSReturns(projected, byOrder).flatMap(order => posProfitRows(order, tenant, warehouse)),
    ...manual.flatMap(order => salesOrderProfitRows(order, warehouse, posNumbers, byOrder.get(id(order._id)))),
  ];
}

module.exports = { getWarehouseProfitAnalysis, summarizeProfit, reportRows };
