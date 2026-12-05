const { id } = require('./linkedReturns.helpers');

function dateLinkedPOSReturns(orders, movementMap) {
  // The shared POS projection assigns quantities across linked receipts. The
  // warehouse report also needs the day on which each stock return happened.
  const remaining = new Map();
  return [...orders].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).map(order => {
    const refunds = (order.refunds || []).flatMap(refund => {
      if (refund.source !== 'sales') return [refund];
      const movements = movementMap.get(id(refund.salesOrderId || order.linkedSalesOrder)) || [];
      const dated = [];
      for (const line of refund.items || []) {
        const product = order.items[line.orderItemIndex];
        if (!product) continue;
        let outstanding = line.quantity;
        for (const movement of movements) {
          if (outstanding <= 0) break;
          if (id(movement.subProduct) !== id(product.subproduct)) continue;
          if (movement.size && id(movement.size) !== id(product.size)) continue;
          if (new Date(movement.date) < new Date(order.placedAt || order.createdAt)) continue;
          const available = remaining.get(id(movement._id)) ?? movement.quantity;
          const count = Math.min(outstanding, available);
          if (!(count > 0)) continue;
          remaining.set(id(movement._id), available - count);
          outstanding -= count;
          dated.push({ ...refund, refundedAt: movement.date, items: [{ ...line, quantity: count }] });
        }
        if (outstanding > 0) dated.push({ ...refund, items: [{ ...line, quantity: outstanding }] });
      }
      return dated;
    });
    return { ...order, refunds };
  });
}

module.exports = { dateLinkedPOSReturns };
