'use strict';
// Product recall: block recalled batches from sale and find every affected order.
// Blocking reuses the existing quarantine mechanics (flag + WarehouseStock.reservedQuantity carve-out,
// same as batch.service quarantineExpiredBatches) so picking and availability already honour it.
const { marketError } = require('./errors');

function validateRecall(recall) {
  if (!recall?.tenantId) throw marketError('RECALL_INVALID', 'Recall needs a tenant');
  if (!Array.isArray(recall.batchIds) || !recall.batchIds.length) throw marketError('RECALL_INVALID', 'Recall needs batch ids');
  if (!recall.reason || String(recall.reason).trim().length < 5) throw marketError('RECALL_INVALID', 'Recall needs a reason');
  return recall;
}

/** Idempotent: already-quarantined batches are skipped, so re-running never double-reserves. */
async function quarantineRecalledBatches({ recall, now = new Date(), WarehouseBatch, WarehouseStock }) {
  validateRecall(recall);
  const batches = await WarehouseBatch.find({
    tenant: recall.tenantId,
    _id: { $in: recall.batchIds },
    quarantined: { $ne: true },
  });
  for (const b of batches) {
    b.quarantined = true;
    b.quarantinedAt = now;
    await b.save();
    await WarehouseStock.updateOne(
      { tenant: recall.tenantId, warehouse: b.warehouse, subProduct: b.subProduct, size: b.size },
      { $inc: { reservedQuantity: b.quantity || 0 } },
    );
  }
  return { quarantinedCount: batches.length };
}

/** Orders (same tenant only) whose line allocations drew from a recalled batch. */
function affectedOrders(orders, recall) {
  validateRecall(recall);
  const ids = new Set(recall.batchIds.map(String));
  return orders
    .filter((o) => String(o.tenantId) === String(recall.tenantId))
    .map((o) => ({
      orderId: o.orderId,
      lines: (o.lines || []).filter((l) => (l.batchAllocations || []).some((a) => ids.has(String(a.batch)))),
    }))
    .filter((o) => o.lines.length);
}

module.exports = { validateRecall, quarantineRecalledBatches, affectedOrders };
