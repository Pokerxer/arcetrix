// services/vendorReturn.stock.js
// Inventory side of a vendor return (purchase refund): when a return is
// CONFIRMED the returned goods physically leave their warehouse, so stock is
// deducted there and a `return_out` movement + InventoryMovement mirror are
// posted. Cancelling a confirmed return reverses it (goods come back in as a
// `returned` movement). Money stays on the VendorReturn document
// (recordRefund) — this file only owns the goods ledger.
//
// Lots (WarehouseBatch): the returned units also leave their lot(s) — the
// returned PO's own lots first (sourcePO / poNumber / the batch number the PO
// received into), then FEFO over the rest. Where the units leave a PO lot the
// PO line's unit cost is taken back out of that lot's blended cost
// (unblendedUnitCost) — user decision 2026-12-07: a returned purchase must not
// hold its cost. Each depletion is recorded on `vendorReturn.batchAllocations`
// so cancelling restores the same lots and re-blends the cost exactly.
// Quarantined lots are never touched. A shortfall in lot quantity is left as
// untracked slack — WarehouseStock stays the authoritative guard.
//
// Deps are injected so unit tests run without MongoDB (same pattern as
// stockTransferReturn.js / stockTransferReceive.js).
const { ValidationError } = require('../utils/errors');
const { allocateFefo } = require('./batch.helpers');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

function returnLines(items = []) {
  const grouped = new Map();
  for (const item of items) {
    if (!item.subProductId || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new ValidationError('Every returned item needs a product and a positive integer quantity');
    }
    const key = `${item.subProductId}:${item.sizeId || ''}`;
    const line = grouped.get(key);
    if (line) line.quantity += item.quantity;
    else grouped.set(key, { subProductId: item.subProductId, subProductName: item.subProductName, sizeId: item.sizeId, quantity: item.quantity });
  }
  return [...grouped.values()];
}

function defaultDeps(deps) {
  return {
    WarehouseStock: deps.WarehouseStock || require('../models/WarehouseStock'),
    WarehouseMovement:
      deps.WarehouseMovement || require('../models/WarehouseMovement'),
    InventoryMovement:
      deps.InventoryMovement || require('../models/InventoryMovement'),
    recalcSubProductStock:
      deps.recalcSubProductStock || require('./warehouseStock.helpers').recalcSubProductStock,
    WarehouseBatch: deps.WarehouseBatch || require('../models/WarehouseBatch'),
    PurchaseOrder: deps.PurchaseOrder || require('../models/PurchaseOrder'),
    batchCosts: deps.batchCosts || require('./batch.service'),
  };
}

const withSession = (query, session) => (session && query && query.session ? query.session(session) : query);

/**
 * What the returned PO tells us about one (subProduct, size): the unit cost it
 * was received at (quantity-weighted over matching lines) and the batch
 * numbers it received into. Falls back to the return line's own unitPrice.
 */
function poLineFacts(po, line, returnItems = []) {
  const matches = (it) => sameId(it.subProductId, line.subProductId)
    && (!line.sizeId || !it.sizeId || sameId(it.sizeId, line.sizeId));
  const batchNumbers = new Set();
  let qty = 0;
  let value = 0;
  for (const it of (po && po.items) || []) {
    if (!matches(it)) continue;
    if (it.receivedBatchNumber) batchNumbers.add(String(it.receivedBatchNumber).trim());
    const q = Number(it.receivedQty) > 0 ? Number(it.receivedQty) : Number(it.quantity) || 0;
    if (Number(it.unitCost) > 0 && q > 0) { qty += q; value += q * Number(it.unitCost); }
  }
  for (const r of (po && po.partialReceipts) || []) {
    if (r.status === 'cancelled') continue;
    for (const it of r.items || []) if (matches(it) && it.batchNumber) batchNumbers.add(String(it.batchNumber).trim());
  }
  let unitCost = qty > 0 ? value / qty : 0;
  if (!(unitCost > 0)) {
    let rq = 0; let rv = 0;
    for (const it of returnItems) {
      if (!matches(it) || !(Number(it.unitPrice) > 0)) continue;
      rq += Number(it.quantity) || 0; rv += (Number(it.quantity) || 0) * Number(it.unitPrice);
    }
    unitCost = rq > 0 ? rv / rq : 0;
  }
  return { unitCost: round2(unitCost), batchNumbers };
}

/**
 * Pure: which lots `quantity` returned units leave. The returned PO's lots
 * (sourcePO, poNumber or a batch number the PO received into) go first, FEFO
 * among them; any remainder comes FEFO from the other open lots. Quarantined
 * and empty lots are never drawn. Allocations carry `fromPO`.
 */
function planLotDepletion(lots, quantity, { poId, poNumber, batchNumbers = new Set() } = {}) {
  const open = (lots || []).filter((l) => (Number(l.quantity) || 0) > 0 && l.quarantined !== true);
  const isPO = (l) => sameId(l.sourcePO, poId)
    || (poNumber && l.poNumber === poNumber)
    || batchNumbers.has(String(l.batchNumber || '').trim());
  const first = allocateFefo(open.filter(isPO), quantity);
  const rest = allocateFefo(open.filter((l) => !isPO(l)), first.remainder);
  return {
    allocations: [
      ...first.allocations.map((a) => ({ ...a, fromPO: true })),
      ...rest.allocations.map((a) => ({ ...a, fromPO: false })),
    ],
    remainder: rest.remainder,
  };
}

/** Take one line's units out of its lots; returns the allocations recorded. */
async function depleteLotsForLine(D, { tenantId, warehouseId, line, sizeId, po, returnItems, session }) {
  if (!sizeId) return [];
  const lots = await withSession(D.WarehouseBatch.find({
    tenant: tenantId, warehouse: warehouseId, subProduct: line.subProductId, size: sizeId,
    quantity: { $gt: 0 }, quarantined: { $ne: true },
  }), session).lean();
  if (!lots || !lots.length) return [];

  const facts = poLineFacts(po, line, returnItems);
  const { allocations } = planLotDepletion(lots, line.quantity, {
    poId: po && po._id, poNumber: po && po.poNumber, batchNumbers: facts.batchNumbers,
  });
  const byId = new Map(lots.map((l) => [String(l._id), l]));
  const recorded = [];
  for (const a of allocations) {
    const lot = byId.get(String(a.batch));
    const before = Number(lot.unitCost) || 0;
    const after = a.fromPO && facts.unitCost > 0
      ? D.batchCosts.unblendedUnitCost(lot.quantity, before, a.quantity, facts.unitCost)
      : before;
    const update = { $inc: { quantity: -a.quantity } };
    if (round2(after) !== round2(before)) update.$set = { unitCost: after };
    const res = await withSession(D.WarehouseBatch.updateOne({
      _id: a.batch, tenant: tenantId, warehouse: warehouseId, subProduct: line.subProductId, size: sizeId,
      quantity: { $gte: a.quantity }, quarantined: { $ne: true },
    }, update), session);
    // Lost a race (lot sold/quarantined meanwhile): leave it as slack rather
    // than fail half-way — WarehouseStock is the guard.
    if (res && res.modifiedCount === 0) continue;
    recorded.push({
      subProductId: line.subProductId, sizeId, batch: a.batch, batchNumber: a.batchNumber,
      quantity: a.quantity, removedUnitCost: a.fromPO ? facts.unitCost : 0,
      unitCostBefore: before, unitCostAfter: update.$set ? after : before,
      quantityAfter: (Number(lot.quantity) || 0) - a.quantity,
    });
  }
  return recorded;
}

/** Put recorded allocations back into their lots and re-blend the cost. */
async function restoreLots(D, { tenantId, warehouseId, allocations, session }) {
  let restored = 0;
  for (const a of allocations || []) {
    if (!a || !a.batch || !(Number(a.quantity) > 0)) continue;
    const lot = await withSession(D.WarehouseBatch.findOne({ _id: a.batch, tenant: tenantId, warehouse: warehouseId }), session);
    if (!lot) continue; // lot deleted since — the units stay untracked slack
    const qty = Number(lot.quantity) || 0;
    const cost = Number(lot.unitCost) || 0;
    const unblended = round2(a.unitCostAfter) !== round2(a.unitCostBefore);
    let next = cost;
    if (unblended) {
      // Untouched since the return: restore the exact pre-return cost.
      // Otherwise re-blend the returned units back in at the PO cost.
      next = qty === Number(a.quantityAfter) && round2(cost) === round2(a.unitCostAfter)
        ? Number(a.unitCostBefore)
        : D.batchCosts.mergedUnitCost(qty, cost, a.quantity, a.removedUnitCost);
    }
    const update = { $inc: { quantity: a.quantity } };
    if (next !== cost) update.$set = { unitCost: next };
    await withSession(D.WarehouseBatch.updateOne({ _id: lot._id, tenant: tenantId, warehouse: warehouseId }, update), session);
    restored += 1;
  }
  return restored;
}

/**
 * Deduct returned goods from the return's warehouse. Idempotent: once
 * stockAdjusted is set it is a no-op. Throws before mutating anything if any
 * line cannot be covered by the warehouse's on-hand.
 */
async function applyVendorReturnStock(vendorReturn, { tenantId, userId, session = null }, deps = {}) {
  const D = defaultDeps(deps);

  if (vendorReturn.stockAdjusted) return { applied: false, reason: 'already-applied' };
  if (!vendorReturn.warehouse) {
    throw new ValidationError('A warehouse is required to deduct returned stock');
  }

  const lines = returnLines(vendorReturn.items);
  if (!lines.length) {
    throw new ValidationError('No returnable items on this return');
  }

  // Pre-flight against every row BEFORE mutating anything.
  const held = [];
  for (const line of lines) {
    const q = {
      tenant: tenantId,
      warehouse: vendorReturn.warehouse,
      subProduct: line.subProductId,
    };
    if (line.sizeId) q.size = line.sizeId;
    const row = await D.WarehouseStock.findOne(q);
    if (!row || row.currentQuantity < line.quantity) {
      throw new ValidationError(
        `Insufficient stock to return to the vendor for ${
          line.subProductName || 'a product'
        } (have ${row ? row.currentQuantity : 0}, need ${line.quantity})`
      );
    }
    held.push({ line, row });
  }

  const po = vendorReturn.purchaseOrder
    ? await withSession(D.PurchaseOrder.findOne({ _id: vendorReturn.purchaseOrder, tenant: tenantId })
      .select('poNumber items partialReceipts'), session).lean()
    : null;

  const ref = `Vendor return ${vendorReturn.returnNumber}`;
  const batchAllocations = [];
  for (const { line, row } of held) {
    batchAllocations.push(...await depleteLotsForLine(D, {
      tenantId, warehouseId: vendorReturn.warehouse, line, sizeId: line.sizeId || row.size,
      po, returnItems: vendorReturn.items, session,
    }));

    const before = row.currentQuantity;
    row.currentQuantity = before - line.quantity;
    await row.save(session ? { session } : undefined);

    await D.WarehouseMovement.create({
      tenant: tenantId,
      warehouse: vendorReturn.warehouse,
      subProduct: line.subProductId,
      size: row.size,
      type: 'return_out',
      quantity: line.quantity,
      balanceAfter: row.currentQuantity,
      reference: ref,
      performedBy: userId,
    });

    await D.InventoryMovement.create({
      tenant: tenantId,
      subProduct: line.subProductId,
      size: row.size,
      warehouse: vendorReturn.warehouse,
      type: 'return_out',
      category: 'out',
      quantity: line.quantity,
      quantityBefore: before,
      quantityAfter: row.currentQuantity,
      reference: ref,
      referenceType: 'vendor_return',
      relatedPurchaseOrder: vendorReturn.purchaseOrder,
      supplier: vendorReturn.vendor,
      supplierName: vendorReturn.vendorName,
      performedBy: userId,
      source: 'system',
    });

    await D.recalcSubProductStock(line.subProductId);
  }

  vendorReturn.batchAllocations = batchAllocations;
  vendorReturn.stockAdjusted = true;
  await vendorReturn.save(session ? { session } : undefined);
  return { applied: true, lines: held.length, lots: batchAllocations.length };
}

/**
 * Reverse a previously-applied return (cancelling a confirmed return): goods
 * come back into the warehouse as a `returned` movement. Idempotent in the
 * other direction (no-op unless stockAdjusted is currently true).
 */
async function reverseVendorReturnStock(vendorReturn, { tenantId, userId, session = null }, deps = {}) {
  const D = defaultDeps(deps);

  if (!vendorReturn.stockAdjusted) return { applied: false, reason: 'not-applied' };
  if (!vendorReturn.warehouse) {
    throw new ValidationError('Return has no warehouse to restore');
  }

  const lines = returnLines(vendorReturn.items);

  // Lots first: only allocations this service recorded (legacy returns never
  // depleted a lot, so there is nothing to put back).
  const lotsRestored = await restoreLots(D, {
    tenantId, warehouseId: vendorReturn.warehouse,
    allocations: vendorReturn.batchAllocations, session,
  });

  const ref = `Vendor return ${vendorReturn.returnNumber} restored`;
  for (const line of lines) {
    const q = {
      tenant: tenantId,
      warehouse: vendorReturn.warehouse,
      subProduct: line.subProductId,
    };
    if (line.sizeId) q.size = line.sizeId;
    let row = await D.WarehouseStock.findOne(q);
    if (!row) {
      // Everything was returned earlier — re-create the stock row to accept
      // the goods back. (Same recovery the transfer receive path uses.)
      row = new D.WarehouseStock({
        tenant: tenantId,
        warehouse: vendorReturn.warehouse,
        subProduct: line.subProductId,
        ...(line.sizeId ? { size: line.sizeId } : {}),
        currentQuantity: 0,
      });
    }
    const before = row.currentQuantity;
    row.currentQuantity = before + line.quantity;
    await row.save(session ? { session } : undefined);

    await D.WarehouseMovement.create({
      tenant: tenantId,
      warehouse: vendorReturn.warehouse,
      subProduct: line.subProductId,
      size: row.size,
      type: 'returned',
      quantity: line.quantity,
      balanceAfter: row.currentQuantity,
      reference: ref,
      performedBy: userId,
    });

    await D.InventoryMovement.create({
      tenant: tenantId,
      subProduct: line.subProductId,
      size: row.size,
      warehouse: vendorReturn.warehouse,
      type: 'return',
      category: 'in',
      quantity: line.quantity,
      quantityBefore: before,
      quantityAfter: row.currentQuantity,
      reference: ref,
      referenceType: 'vendor_return',
      relatedPurchaseOrder: vendorReturn.purchaseOrder,
      supplier: vendorReturn.vendor,
      supplierName: vendorReturn.vendorName,
      performedBy: userId,
      source: 'system',
    });

    await D.recalcSubProductStock(line.subProductId);
  }

  vendorReturn.batchAllocations = [];
  vendorReturn.stockAdjusted = false;
  await vendorReturn.save(session ? { session } : undefined);
  return { applied: true, lines: lines.length, lots: lotsRestored };
}

module.exports = {
  returnLines,
  poLineFacts,
  planLotDepletion,
  applyVendorReturnStock,
  reverseVendorReturnStock,
};