const { productFields, positiveCost, minor } = require('./warehouseProfitRows');
const { id } = require('./linkedReturns.helpers');
const { allocatedMinor } = require('../utils/allocatedMinor');

function salesOrderProfitRows(order, warehouseId, posReceipts, movements) {
  const lines = new Map(order.items.map(item => [id(item._id), item]));
  const slots = [];
  const fulfilled = new Map();
  const events = [];
  const merchandiseByLine = allocateMerchandise(order);
  const shipments = [...(order.fulfillments || [])].sort((a, b) => new Date(a.at) - new Date(b.at));
  for (const [shipmentIndex, shipment] of shipments.entries()) {
    const source = id(shipment.warehouseId);
    if (!shipment.at || (shipment.status && !['posted', 'reconciled'].includes(shipment.status))) continue;
    const pos = shipment.status === 'reconciled' || posReceipts.has(shipment.ref);
    if (!source && !pos) continue;
    for (const fulfillment of shipment.items || []) {
      const item = lines.get(fulfillment.lineId);
      if (!(fulfillment.qty > 0) || !(item?.quantity > 0)) continue;
      const cost = positiveCost(fulfillment.profitUnitCost) ? minor(fulfillment.profitUnitCost * fulfillment.qty) : null;
      const previousQty = fulfilled.get(fulfillment.lineId) || 0;
      const nextQty = previousQty + fulfillment.qty;
      fulfilled.set(fulfillment.lineId, nextQty);
      const row = {
        ...productFields(item), date: shipment.at, eventId: id(shipment._id) || `shipment-${shipmentIndex}`,
        gross: allocatedMinor(minor((item.unitPrice || 0) * item.quantity), item.quantity, previousQty, nextQty),
        tax: allocatedMinor(minor(item.taxAmount), item.quantity, previousQty, nextQty),
        paymentMethod: shipment.paymentMethod || order.paymentMethod, invoiced: Boolean(order.relatedInvoice),
        validatedFrom: order.confirmedAt, customer: order.customerSnapshot ? {
          firstName: order.customerSnapshot.name, phone: order.customerSnapshot.phone,
          customerId: id(order.customerSnapshot.customerId),
        } : undefined, quantity: fulfillment.qty,
        revenue: allocatedMinor(merchandiseByLine.get(item), item.quantity, previousQty, nextQty), cost,
        channel: 'sale', documentType: 'salesOrder', documentId: id(order._id),
        currency: order.currency || 'NGN', reference: order.soNumber,
      };
      slots.push({ item, row, source, pos, returned: 0 });
      if (!pos && source === id(warehouseId)) events.push(row);
    }
  }

  const remaining = new Map(order.items.map(item => [id(item._id), item.returnedQty || 0]));
  for (const [returnIndex, movement] of (movements || []).entries()) {
    const linkedLine = lines.get(id(movement.relatedSalesOrderLine));
    const matches = linkedLine ? [linkedLine] : order.items.filter(item =>
      id(item.subproduct) === id(movement.subProduct) && id(item.size) === id(movement.size));
    if (matches.length !== 1) continue;
    const item = matches[0];
    const key = id(item._id);
    let quantity = Math.min(remaining.get(key) || 0, movement.quantity);
    remaining.set(key, (remaining.get(key) || 0) - quantity);
    const eligible = slots.filter(slot => slot.item === item && new Date(slot.row.date) <= new Date(movement.date));
    // Sales returns already assigned to POS by the shared return projection
    // consume that shipment's capacity before any manual shipment.
    eligible.sort((a, b) => Number(b.pos) - Number(a.pos));
    for (const slot of eligible) {
      if (quantity <= 0) break;
      const { row } = slot;
      const take = Math.min(quantity, row.quantity - slot.returned);
      if (take <= 0) continue;
      const share = value => allocatedMinor(value, row.quantity, slot.returned, slot.returned + take);
      if (!slot.pos && slot.source === id(warehouseId)) events.push({
        ...row, date: movement.date, eventId: id(movement._id) || `return-${returnIndex}`, quantity: -take,
        revenue: -share(row.revenue), returnedValue: share(row.revenue), gross: 0, tax: -share(row.tax),
        cost: row.cost === null ? null : -share(row.cost),
      });
      slot.returned += take;
      quantity -= take;
    }
  }
  return events;
}

function allocateMerchandise(order) {
  const lines = order.items.map(item => [item, Math.max(0, minor((item.lineTotal || 0) - (item.promoDiscount || 0)))]);
  const merchandise = lines.reduce((sum, [item, subtotal]) => sum + subtotal, 0);
  const discount = Math.max(0, Math.min(merchandise, minor(
    (order.couponDiscount || 0) + (order.pricelistCartDiscount || 0) + (order.loyaltyRedeemed || 0)
  )));
  let previous = 0;
  return new Map(lines.map(([item, subtotal]) => {
    const share = allocatedMinor(discount, merchandise, previous, previous + subtotal);
    previous += subtotal;
    return [item, subtotal - share];
  }));
}

module.exports = { salesOrderProfitRows };
