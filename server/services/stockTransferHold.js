// services/stockTransferHold.js
//
// In-transit stock for warehouse/shop transfers. Dispatch does not move stock
// (batches and valuation still move on receipt — see stockTransferReceive.js);
// it HOLDS the sent units at the source as WarehouseStock.reservedQuantity,
// the same allocate → consume/release pattern sales reservations use. So:
//   dispatch 40 of 100  → source on-hand 100, reserved 40, available 60
//   receive 25          → source 75 / reserved 15, destination +25
//   cancel / short-close→ remaining hold released, source available again
// In transit for a line = item.heldQty.

const { ValidationError } = require('../utils/errors');
const { issuePredicate } = require('./stockProtection');

const isProductLine = item => !item.lineType || item.lineType === 'product';

function stockKey(transfer, item, tenantId) {
  const key = { tenant: tenantId, warehouse: transfer.sourceWarehouse, subProduct: item.subProductId };
  if (item.sizeId) key.size = item.sizeId;
  return key;
}

/** Hold every dispatched line at the source. Call inside a transaction. */
async function holdTransferStock({ transfer, tenantId, session }, deps = {}) {
  const {
    WarehouseStock = require('../models/WarehouseStock'),
    recalcSubProductStock = require('./warehouseStock.helpers').recalcSubProductStock,
  } = deps;
  const touched = new Set();
  for (const item of transfer.items) {
    const qty = Number(item.quantity) || 0;
    if (!isProductLine(item) || qty <= 0) continue;
    const changed = await WarehouseStock.updateOne(
      { ...stockKey(transfer, item, tenantId), ...issuePredicate(qty) },
      { $inc: { reservedQuantity: qty } },
      { session },
    );
    if (!changed.modifiedCount) {
      throw new ValidationError(
        `Insufficient available stock for "${item.subProductName}"${item.sizeName ? ` (${item.sizeName})` : ''}`,
      );
    }
    item.heldQty = qty;
    touched.add(String(item.subProductId));
  }
  transfer.stockHeldAt = new Date();
  for (const id of touched) await recalcSubProductStock(id, session, tenantId);
}

/** Release whatever is still held (cancel / close with shortage). */
async function releaseTransferHold({ transfer, tenantId, session }, deps = {}) {
  const {
    WarehouseStock = require('../models/WarehouseStock'),
    recalcSubProductStock = require('./warehouseStock.helpers').recalcSubProductStock,
  } = deps;
  const touched = new Set();
  for (const item of transfer.items) {
    const held = Number(item.heldQty) || 0;
    if (held <= 0) continue;
    // Clamp at zero: never let a release drive reserved negative if another
    // flow already consumed part of it.
    await WarehouseStock.updateOne(
      stockKey(transfer, item, tenantId),
      [{ $set: { reservedQuantity: { $max: [0, { $subtract: [{ $ifNull: ['$reservedQuantity', 0] }, held] }] } } }],
      { session, updatePipeline: true },
    );
    item.heldQty = 0;
    touched.add(String(item.subProductId));
  }
  for (const id of touched) await recalcSubProductStock(id, session, tenantId);
}

module.exports = { holdTransferStock, releaseTransferHold };
