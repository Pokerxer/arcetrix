const { orderLineNetTotals } = require('./posAnalyticsNet.service');
const { settled } = require('./posSessionTotals.service');
const { id } = require('./linkedReturns.helpers');
const { computeTransferMoney } = require('./stockTransfer.money');
const { allocatedMinor } = require('../utils/allocatedMinor');
const { costLayersWithFallback, needsSourceCost, positiveCost } = require('./transferSourceCost');

const minor = value => Math.round((Number(value) || 0) * 100);
const byDate = (a, b) => new Date(a.date) - new Date(b.date);

function productFields(item) {
  return {
    productId: id(item.product),
    subproductId: id(item.subProductId || item.subproduct),
    sizeId: id(item.sizeId || item.size),
    product: item.subProductName || item._name || item.productName || item.name || item.product?.name || 'Product',
    variant: item.sizeName || item._variant || item.size?.displayName || item.size?.size || '',
    sku: item.sku || item._sku || item.size?.sku || item.subproduct?.sku || '',
  };
}

function layerCost(layers, start, quantity) {
  let covered = 0;
  let costBefore = 0;
  let costAfter = 0;
  let offset = 0;
  const end = start + quantity;
  for (const layer of layers || []) {
    const next = offset + layer.quantity;
    const used = Math.max(0, Math.min(next, end) - Math.max(offset, start));
    if (positiveCost(layer.unitCost)) {
      covered += used;
      costBefore += layer.unitCost * Math.max(0, Math.min(layer.quantity, start - offset));
      costAfter += layer.unitCost * Math.max(0, Math.min(layer.quantity, end - offset));
    }
    offset = next;
  }
  return covered >= quantity - 1e-8 ? minor(costAfter) - minor(costBefore) : null;
}

function transferProfitRows(transfer, destination = '', historicalCost) {
  if (transfer.internalSale === false) return [];
  const rows = [];
  const slots = new Map();
  const costs = new Map((transfer.profitReceipts || []).map(snapshot => [id(snapshot.receiptId), snapshot.lines]));
  const terms = computeTransferMoney(transfer.items).lines;
  const common = {
    channel: 'transfer', documentType: 'transfer', documentId: id(transfer._id),
    reference: transfer.transferNumber, currency: transfer.currency || 'NGN', destination,
    destinationId: id(transfer.destinationWarehouse), validatedFrom: transfer.dispatchedAt,
  };
  const post = (line, date, savedLayers = [], eventId) => {
    const item = transfer.items[line.itemIndex];
    if (!item || (item.lineType && item.lineType !== 'product') || !(line.quantity > 0) || !date) return;
    if (transfer.internalSale !== true && !(item.costPrice > 0)) return;
    const prior = slots.get(line.itemIndex) || [];
    const previous = prior.reduce((sum, receipt) => sum + receipt.quantity, 0);
    const unitValue = Math.max(0, terms[line.itemIndex].net) / item.quantity;
    const prorate = unit => minor(unit * (previous + line.quantity)) - minor(unit * previous);
    const revenue = prorate(unitValue);
    const fallback = historicalCost && common.currency === 'NGN' && needsSourceCost(savedLayers, line.quantity)
      ? historicalCost(item, date) : undefined;
    const layers = costLayersWithFallback(savedLayers, line.quantity, fallback);
    const cost = layerCost(layers, 0, line.quantity);
    const row = {
      ...common, ...productFields(item), date, eventId, quantity: line.quantity, revenue,
      gross: prorate(item.costPrice || 0), tax: line.taxMinor ?? allocatedMinor(Math.max(0, minor(terms[line.itemIndex].tax)), item.quantity, previous, previous + line.quantity),
      cost, ...(cost !== null && layers.some(layer => layer.estimated) ? { costEstimated: true } : {}),
    };
    rows.push(row);
    prior.push({ ...row, layers, reversed: 0 });
    slots.set(line.itemIndex, prior);
  };

  const receipts = [...(transfer.receipts || [])].sort((a, b) => new Date(a.receivedAt) - new Date(b.receivedAt));
  for (const receipt of receipts) {
    // WarehouseBatch holds native amounts without a source currency.
    const saved = common.currency === 'NGN' ? costs.get(id(receipt._id)) || [] : [];
    for (const line of receipt.lines || []) {
      post(line, receipt.receivedAt, saved.find(cost => cost.itemIndex === line.itemIndex)?.layers, id(receipt._id));
    }
  }
  // Some older completed documents predate the receipts array.
  if (!receipts.some(receipt => receipt.lines?.length) && transfer.completedDate) {
    transfer.items.forEach((item, itemIndex) => post({
      itemIndex, quantity: Math.max(item.receivedQty || 0, item.transferredQty || 0),
    }, transfer.completedDate));
  }
  const returns = [...(transfer.returns || [])].sort((a, b) => new Date(a.returnedAt) - new Date(b.returnedAt));
  for (const [returnIndex, entry] of returns.entries()) {
    if (!entry.returnedAt) continue;
    for (const line of entry.lines || []) {
      let outstanding = line.quantity;
      for (const slot of slots.get(line.itemIndex) || []) {
        if (outstanding <= 0) break;
        if (new Date(slot.date) > new Date(entry.returnedAt)) continue;
        const take = Math.min(outstanding, slot.quantity - slot.reversed);
        if (take <= 0) continue;
        const end = slot.reversed + take;
        const revenue = allocatedMinor(slot.revenue, slot.quantity, slot.reversed, end);
        const cost = slot.cost === null ? null : layerCost(slot.layers, slot.reversed, take);
        const { layers, reversed, ...base } = slot;
        rows.push({ ...base, eventId: id(entry._id) || `return-${returnIndex}`, date: entry.returnedAt,
          quantity: -take, gross: 0, tax: -allocatedMinor(slot.tax, slot.quantity, slot.reversed, end),
          returnedValue: revenue, revenue: -revenue, cost: cost === null ? null : -cost });
        slot.reversed = end;
        outstanding -= take;
      }
    }
  }
  return rows;
}

function posProfitRows(order, tenantId, warehouseId) {
  if (!settled(order)) return [];
  const date = order.placedAt || order.createdAt;
  if (!date) return [];
  const items = order.items || [];
  const common = {
    channel: 'sale', documentType: 'pos', documentId: id(order._id),
    reference: order.receiptNumber || order.orderNumber, currency: order.currency || 'NGN',
    staff: order.posStaff?.firstName || order.posStaff?.posName ? {
      firstName: order.posStaff.firstName || '', lastName: order.posStaff.lastName || '', posName: order.posStaff.posName,
    } : undefined,
    terminal: order.posSessionId?.terminalType, openedAt: order.posSessionId?.openedAt,
    paymentMethod: order.paymentMethod, validatedFrom: order.createdAt,
    customer: id(order.tenant) === id(tenantId) && order.paymentDetails?.customer ? {
      firstName: order.paymentDetails.customer.firstName, lastName: order.paymentDetails.customer.lastName,
      phone: order.paymentDetails.customer.phone, customerId: id(order.paymentDetails.customer.customerId),
    } : undefined,
    splitPayments: order.paymentDetails?.splitPayments?.map(({ method, amount }) => ({ method, amount })),
  };
  const lines = items.map((item, index) => ({ item, index }))
    .filter(({ item }) => id(item.tenant || order.tenant) === id(tenantId) &&
      id(item.warehouse || order.posWarehouse) === id(warehouseId));
  if (!lines.length) return [];
  // POS refund entries use merchandise prices. Run the same return allocator
  // on merchandise only so reversing tax never creates leftover sales.
  const taxTotal = items.reduce((sum, item) => sum + minor(item.taxAmount), 0);
  const merchandiseOrder = {
    ...order,
    totalAmount: (minor(order.totalAmount) - taxTotal - minor(order.roundingAmount)) / 100,
    roundingAmount: 0,
    items: items.map(item => ({ ...item, taxAmount: 0 })),
  };
  const totals = refunds => orderLineNetTotals({ ...merchandiseOrder, refunds });
  const cost = (item, before, after) => before === after ? 0 : positiveCost(item.vendorPriceAtPurchase)
    ? minor(item.vendorPriceAtPurchase * after) - minor(item.vendorPriceAtPurchase * before)
    : null;
  const taxRemaining = (item, total) => {
    const tax = minor(item.taxAmount);
    return tax - allocatedMinor(tax, item.quantity, 0, item.quantity - total.netQuantity);
  };
  let previous = totals([]);
  const grossBasis = items.reduce((sum, item) => sum + (item.itemSubtotal || 0), 0);
  const rows = lines.map(({ item, index }) => ({
    ...common, ...productFields(item), date, eventId: 'sale', quantity: item.quantity,
    gross: minor(item.priceAtPurchase ? item.priceAtPurchase * item.quantity : item.itemSubtotal),
    tax: minor(item.taxAmount),
    tips: grossBasis > 0 ? minor((order.tipAmount || 0) * (item.itemSubtotal || 0) / grossBasis) : 0,
    revenue: minor(previous[index].netSales), cost: cost(item, 0, item.quantity),
  }));
  const refunds = (order.refunds || []).map(refund => ({ ...refund, date: refund.refundedAt || date })).sort(byDate);
  refunds.forEach((refund, refundIndex) => {
    const next = totals(refunds.slice(0, refundIndex + 1));
    const cash = refund.source === 'sales' ? [] : cashForLines(refund, items);
    lines.forEach(({ item, index }) => {
      const before = previous[index].netQuantity;
      const after = next[index].netQuantity;
      const quantity = after - before;
      const revenue = minor(next[index].netSales) - minor(previous[index].netSales);
      const cashRefund = cash[index] || 0;
      if (quantity === 0 && revenue === 0 && cashRefund === 0) return;
      rows.push({ ...common, ...productFields(item), date: refund.date, eventId: `refund-${refundIndex}`,
        quantity, revenue, cost: cost(item, before, after), returnedValue: Math.max(0, -revenue),
        tax: taxRemaining(item, next[index]) - taxRemaining(item, previous[index]),
        cashRefund,
      });
    });
    previous = next;
  });
  return rows;
}

function cashForLines(refund, items) {
  const amounts = Array(items.length).fill(0);
  for (const line of refund.items || []) {
    if (line.orderItemIndex >= 0 && line.orderItemIndex < items.length) {
      amounts[line.orderItemIndex] += minor(line.amount);
    }
  }
  const reported = amounts.reduce((sum, amount) => sum + amount, 0);
  const weights = reported > 0 ? amounts : items.map(item => minor(item.itemSubtotal ?? (item.priceAtPurchase || 0) * item.quantity));
  const base = weights.reduce((sum, weight) => sum + weight, 0);
  const total = minor(refund.totalRefunded);
  let previous = 0;
  return weights.map(weight => {
    const share = allocatedMinor(total, base, previous, previous + weight);
    previous += weight;
    return share;
  });
}

module.exports = { transferProfitRows, posProfitRows, productFields, positiveCost, minor };
