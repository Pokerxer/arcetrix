// services/stockTransferReceive.js
//
// Physical half of transfer-as-purchase: given validated receive lines, move
// the stock and value it. Quantities/bookkeeping on the StockTransfer document
// (receipts[], receivedQty, status) stay in the controller — this module only
// touches inventory, so it can be exercised without MongoDB.
//
// The receipt workflow supplies the same session it uses to save the transfer.

const { ValidationError } = require('../utils/errors');
const { isBaseCurrency } = require('../constants/currencies');
const { tenantCurrency } = require('../plugins/tenantCurrencyDefault');
const { computeTransferMoney } = require('./stockTransfer.money');
const { costLayersWithFallback, needsSourceCost, receiptFallbackCost } = require('./transferSourceCost');

async function receiveStockTransferLines(
  { transfer, tenantId, userId, lines, session },
  deps = {}
) {
  const {
    batchService = require('./batch.service'),
    WarehouseStock = require('../models/WarehouseStock'),
    WarehouseMovement = require('../models/WarehouseMovement'),
    InventoryMovement = require('../models/InventoryMovement'),
    recalcSubProductStock = require('./warehouseStock.helpers').recalcSubProductStock,
  } = deps;

  const money = computeTransferMoney(transfer.items, transfer.deliveryCharge);
  const baseCode = await tenantCurrency(tenantId);
  const touched = new Set();
  const costLines = [];
  const inSession = query => session ? query.session(session) : query;
  const writeOptions = session ? { session, ordered: true } : undefined;

  for (const line of lines) {
    const i = Number(line.itemIndex);
    const item = transfer.items[i];
    if (!item) throw new ValidationError(`Receive line ${i}: invalid item index`);
    const qty = Number(line.quantity);
    const outstanding = (item.quantity || 0) - (item.receivedQty || 0);
    if (!(qty > 0) || qty > outstanding) {
      throw new ValidationError(
        `"${item.subProductName}"${item.sizeName ? ` (${item.sizeName})` : ''}: ` +
          `cannot receive ${qty}, ${outstanding} outstanding`
      );
    }

    const eff = money.lines[i].effectiveUnitCost;
    // What the destination paid per unit, recorded on its arrival so a later
    // onward transfer or sale from there has a real cost. NGN only: movements
    // carry no currency and the report reads them as NGN.
    const arrivalCost = isBaseCurrency(transfer.currency, baseCode) && eff > 0 ? eff : null;
    const arrivalPriced = arrivalCost === null ? {} : { unitCost: arrivalCost, totalCost: Math.round(arrivalCost * qty * 100) / 100 };
    const srcQ = { tenant: tenantId, warehouse: transfer.sourceWarehouse, subProduct: item.subProductId };
    if (item.sizeId) srcQ.size = item.sizeId;
    const src = await inSession(WarehouseStock.findOne(srcQ));
    if (!src || src.currentQuantity < qty) {
      throw new ValidationError(`Insufficient stock for "${item.subProductName}"`);
    }
    const allocations = await batchService.transferBatchesFefo({
      tenantId, subProduct: item.subProductId, size: item.sizeId || src.size,
      fromWarehouse: transfer.sourceWarehouse, toWarehouse: transfer.destinationWarehouse,
      quantity: qty, destUnitCost: eff,
      ...(transfer.internalSale !== false ? { captureSourceCost: true } : {}),
    }, session);
    if (transfer.internalSale !== false) {
      const layers = (allocations || []).map(({ quantity, unitCost }) => ({ quantity, unitCost }));
      const scope = { ...srcQ, size: item.sizeId || src.size };
      const fallback = isBaseCurrency(transfer.currency, baseCode) && needsSourceCost(layers, qty)
        ? await receiptFallbackCost(scope, session, deps) : undefined;
      costLines.push({ itemIndex: i, layers: costLayersWithFallback(layers, qty, fallback) });
    }
    src.currentQuantity -= qty;
    // Dispatched lines were held at the source (stockTransferHold.js); the
    // units now leave for real, so the matching part of the hold goes too.
    const held = Math.min(qty, Number(item.heldQty) || 0);
    if (held > 0) {
      src.reservedQuantity = Math.max(0, (src.reservedQuantity || 0) - held);
      item.heldQty -= held;
    }
    await src.save(session ? { session } : undefined);

    const dstQ = { tenant: tenantId, warehouse: transfer.destinationWarehouse, subProduct: item.subProductId, size: src.size };
    let dst = await inSession(WarehouseStock.findOne(dstQ));
    if (!dst) {
      dst = new WarehouseStock({
        tenant: tenantId, warehouse: transfer.destinationWarehouse,
        subProduct: item.subProductId, size: item.sizeId || src.size,
      });
    }
    dst.currentQuantity += qty;
    await dst.save(session ? { session } : undefined);

    await WarehouseMovement.create([
      { tenant: tenantId, warehouse: transfer.sourceWarehouse, subProduct: item.subProductId,
        size: src.size, type: 'transfer_out', quantity: qty,
        balanceAfter: src.currentQuantity,
        reference: `Transfer ${transfer.transferNumber}`, performedBy: userId },
      { tenant: tenantId, warehouse: transfer.destinationWarehouse, subProduct: item.subProductId,
        size: dst.size, type: 'transfer_in', quantity: qty,
        balanceAfter: dst.currentQuantity, ...(arrivalCost === null ? {} : { unitCost: arrivalCost }),
        reference: `Transfer ${transfer.transferNumber}`, performedBy: userId },
    ], writeOptions);

    // Mirror the pair into the unified product ledger (what History tabs read),
    // A failed ledger write aborts a transactional receipt along with its stock.
    try {
      const base = {
        tenant: tenantId,
        subProduct: item.subProductId,
        reference: `Transfer ${transfer.transferNumber}`,
        referenceType: 'transfer',
        sourceWarehouse: transfer.sourceWarehouse,
        destinationWarehouse: transfer.destinationWarehouse,
        performedBy: userId,
        performedAt: new Date(),
        source: 'system',
      };
      await InventoryMovement.create([
        {
          ...base,
          warehouse: transfer.sourceWarehouse,
          size: src.size,
          type: 'transfer_out',
          category: 'transfer',
          quantity: qty,
          quantityBefore: src.currentQuantity + qty,
          quantityAfter: src.currentQuantity,
        },
        {
          ...base,
          warehouse: transfer.destinationWarehouse,
          size: dst.size,
          type: 'transfer_in',
          category: 'transfer',
          quantity: qty,
          quantityBefore: dst.currentQuantity - qty,
          quantityAfter: dst.currentQuantity,
          ...arrivalPriced,
        },
      ], writeOptions);
    } catch (err) {
      if (session) throw err;
      console.error(`[stockTransferReceive] InventoryMovement mirror failed: ${err.message}`);
    }

    touched.add(String(item.subProductId));
  }

  for (const subId of touched) await recalcSubProductStock(subId, session, tenantId);
  return costLines;
}

module.exports = { receiveStockTransferLines };
