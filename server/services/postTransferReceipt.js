const mongoose = require('mongoose');
const StockTransfer = require('../models/StockTransfer');
const Warehouse = require('../models/Warehouse');
const { receiveStockTransferLines } = require('./stockTransferReceive');
const { computeTransferMoney } = require('./stockTransfer.money');
const { allocatedMinor } = require('../utils/allocatedMinor');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');

function receiptLines(input) {
  if (!Array.isArray(input) || !input.length) {
    throw new ValidationError('At least one received quantity is required');
  }
  const seen = new Set();
  return input.map(line => {
    const itemIndex = Number(line?.itemIndex);
    const quantity = Number(line?.quantity);
    if (line?.itemIndex == null || !Number.isSafeInteger(itemIndex) || itemIndex < 0
      || !Number.isFinite(quantity) || quantity < 1 || seen.has(itemIndex)) {
      throw new ValidationError('Choose a positive received quantity for each distinct transfer line');
    }
    seen.add(itemIndex);
    return { itemIndex, quantity, note: String(line.note ?? '').trim().slice(0, 300) };
  }).sort((left, right) => left.itemIndex - right.itemIndex);
}

async function postTransferReceipt({ id, tenantId, userId, lines, requestId, authorize }) {
  const normalized = receiptLines(lines);
  if (requestId != null && (typeof requestId !== 'string' || !/^[\w-]{1,100}$/.test(requestId))) {
    throw new ValidationError('Invalid receipt request ID');
  }

  return mongoose.connection.transaction(async session => {
    const transfer = await StockTransfer.findOne({ _id: id, tenant: tenantId }).select('+profitReceipts').session(session);
    if (!transfer) throw new NotFoundError('Stock transfer not found');
    await authorize(transfer);
    const existing = requestId && transfer.receipts.find(receipt => receipt.requestId === requestId);
    if (existing) {
      if (JSON.stringify(receiptLines(existing.lines)) !== JSON.stringify(normalized)) {
        throw new ConflictError('This receipt request was already used with different details');
      }
      return { transfer, posted: false };
    }
    if (!['in_transit', 'partially_received'].includes(transfer.status)) {
      throw new ValidationError('Only dispatched transfers can be received');
    }
    const warehouseCount = await Warehouse.countDocuments({
      _id: { $in: [transfer.sourceWarehouse, transfer.destinationWarehouse] }, tenant: tenantId,
    }).session(session);
    if (warehouseCount !== 2) throw new NotFoundError('Transfer warehouses not found in this tenant');
    const costLines = await receiveStockTransferLines({ transfer, tenantId, userId, lines: normalized, session });

    const terms = computeTransferMoney(transfer.items).lines;
    const postedLines = normalized.map(line => {
      const { itemIndex, quantity } = line;
      const item = transfer.items[itemIndex];
      const previousQty = item.receivedQty || 0;
      item.receivedQty = previousQty + quantity;
      item.transferredQty = item.receivedQty;
      const lineTax = Math.max(0, Math.round(terms[itemIndex].tax * 100));
      return { ...line, taxMinor: allocatedMinor(lineTax, item.quantity, previousQty, item.receivedQty) };
    });
    transfer.receipts.push({ requestId, receivedBy: userId, receivedAt: new Date(), lines: postedLines });
    const complete = transfer.items.every(item => (item.receivedQty || 0) >= (item.quantity || 0));
    if (costLines.length) {
      transfer.profitReceipts ??= [];
      transfer.profitReceipts.push({ receiptId: transfer.receipts.at(-1)._id, lines: costLines });
    }
    transfer.status = complete ? 'completed' : 'partially_received';
    if (complete) {
      transfer.completedDate = new Date();
      transfer.completedBy = userId;
    }
    await transfer.save({ session });
    return { transfer, posted: true };
  });
}

module.exports = { postTransferReceipt };
