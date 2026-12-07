// server/services/batch.service.js — DB operations for the WarehouseBatch sub-ledger.
const WarehouseBatch = require('../models/WarehouseBatch');
const { buildBatchNumber, nextBatchSeq, formatBatchDate, allocateFefo } = require('./batch.helpers');
const { ValidationError, ConflictError } = require('../utils/errors');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Weighted-average unit cost when incoming stock merges into an existing lot. */
function mergedUnitCost(oldQty, oldCost, incQty, incCost) {
  const oq = Number(oldQty) || 0;
  const iq = Number(incQty) || 0;
  if (iq <= 0) return round2(Number(oldCost) || 0);
  if (oq <= 0) return round2(Number(incCost) || 0);
  return round2((oq * (Number(oldCost) || 0) + iq * (Number(incCost) || 0)) / (oq + iq));
}

/**
 * Build the next auto batch number for a (warehouse, subProduct, size) on a date:
 * `${SKU}-${YYYYMMDD}-${seq}`.
 */
async function generateBatchNumber({ tenantId, warehouseId, subProduct, size, sku, date = new Date() }) {
  const prefix = `${sku}-${formatBatchDate(date)}`;
  const existing = await WarehouseBatch.find({
    tenant: tenantId, warehouse: warehouseId, subProduct, size,
  }).select('batchNumber').lean();
  const seq = nextBatchSeq(existing.map((b) => b.batchNumber), prefix);
  return buildBatchNumber(sku, date, seq);
}

function sameExpiry(a, b) {
  const ta = a ? new Date(a).getTime() : null;
  const tb = b ? new Date(b).getTime() : null;
  return ta === tb;
}

/**
 * Create a batch, or merge into an existing one with the same batchNumber for the
 * (wh, sub, size) when the expiry matches. Different expiry on an existing number
 * is a conflict. Pass an optional Mongoose session for transactional writes.
 * Does not modify WarehouseStock (the caller increments stock separately).
 */
async function receiveBatch(
  { tenantId, warehouseId, subProduct, size, product, batchNumber, quantity, unitCost = 0, expiryDate = null, sourcePO, poNumber },
  session = null
) {
  if (!(quantity > 0)) throw new ValidationError('Received quantity must be positive');
  const cost = unitCost > 0 ? unitCost : 0;

  const q = WarehouseBatch.findOne({
    tenant: tenantId, warehouse: warehouseId, subProduct, size, batchNumber,
  });
  if (session) q.session(session);
  const existing = await q;

  if (existing) {
    if (!sameExpiry(existing.expiryDate, expiryDate)) {
      throw new ValidationError(
        `Batch "${batchNumber}" already exists with a different expiry date; use a different batch number.`
      );
    }
    // Blend the lot's unit cost as a quantity-weighted average of the existing
    // on-hand and the incoming receipt (only when a new cost is supplied).
    if (cost > 0) {
      const prevQty = existing.quantity || 0;
      const prevCost = existing.unitCost || 0;
      const totalQty = prevQty + quantity;
      existing.unitCost = totalQty > 0
        ? (prevQty * prevCost + quantity * cost) / totalQty
        : cost;
    }
    existing.quantity = (existing.quantity || 0) + quantity;
    existing.initialQuantity = (existing.initialQuantity || 0) + quantity;
    await existing.save(session ? { session } : undefined);
    return existing;
  }

  const doc = {
    tenant: tenantId, warehouse: warehouseId, subProduct, size, product,
    batchNumber, quantity, initialQuantity: quantity, unitCost: cost,
    expiryDate, receivedDate: new Date(), sourcePO, poNumber,
  };
  if (session) {
    const [created] = await WarehouseBatch.create([doc], { session });
    return created;
  }
  return WarehouseBatch.create(doc);
}

/**
 * Undo mergedUnitCost: take `outQty` units valued at `outCost` back out of a
 * lot of `qty` units at `cost`. Used when a transfer is returned, so the
 * transfer's price stops counting in the lot it was blended into (user
 * decision 2026-12-07: a returned transfer or purchase must not hold its cost).
 * Keeps the current cost when nothing would remain or the result is not a
 * positive price (the lot has moved on too far to separate the two).
 */
function unblendedUnitCost(qty, cost, outQty, outCost) {
  const q = Number(qty) || 0;
  const c = Number(cost) || 0;
  const oq = Number(outQty) || 0;
  const oc = Number(outCost);
  if (oq <= 0 || !(oc > 0) || q - oq <= 0) return round2(c);
  const next = (q * c - oq * oc) / (q - oq);
  return Number.isFinite(next) && next > 0 ? round2(next) : round2(c);
}

/**
 * Deplete `quantity` from a (wh, sub, size)'s open batches. Returns the
 * allocations actually drawn from batches (caller persists them on the order
 * line). Any remainder is silently left to untracked slack — WarehouseStock is
 * the authoritative guard and is decremented by the caller.
 *
 * `order` ('fefo'|'fifo') and `excludeExpired` honour the tenant's fefoPicking
 * and blockExpiredStock settings; when expired batches are excluded they are
 * left untouched in the sub-ledger rather than depleted.
 * Online checkout requires full coverage, except marketplace ledger stock
 * with no open non-quarantined lots ('if_batched').
 */
async function depleteBatchesFefo(
  { tenantId, warehouseId, subProduct, size, quantity, order = 'fefo', excludeExpired = false, coverage },
  session = null
) {
  let query = WarehouseBatch.find({
    tenant: tenantId, warehouse: warehouseId, subProduct, size, quantity: { $gt: 0 }, quarantined: { $ne: true },
  });
  if (session) query = query.session(session);
  const batches = await query.lean();

  const { allocations, remainder } = allocateFefo(batches, quantity, { order, excludeExpired });
  if (remainder && (coverage === 'required' || (coverage === 'if_batched' && batches.length))) {
    throw new ConflictError('Eligible batches do not cover this order');
  }
  for (const a of allocations) {
    const update = WarehouseBatch.updateOne({ _id: a.batch, tenant: tenantId, warehouse: warehouseId, subProduct, size, quantity: { $gte: a.quantity }, quarantined: { $ne: true } }, { $inc: { quantity: -a.quantity } });
    if (session) update.session(session);
    const result = await update;
    if (result?.modifiedCount === 0) throw Object.assign(new Error('Batch availability changed; retry with fresh stock'), { code: 'STOCK_UNAVAILABLE', statusCode: 409 });
  }
  return allocations;
}

/**
 * Sum the on-hand quantity of already-expired batches for a (wh, sub, size).
 * Used to gate sales when blockExpiredStock is on: sellable = onHand − expired.
 */
async function expiredQuantity({ tenantId, warehouseId, subProduct, size, now = new Date() }, session = null) {
  let query = WarehouseBatch.find({
    tenant: tenantId, warehouse: warehouseId, subProduct, size,
    quantity: { $gt: 0 }, expiryDate: { $ne: null, $lte: now },
  }).select('quantity');
  if (session) query = query.session(session);
  const batches = await query.lean();
  return batches.reduce((s, b) => s + (b.quantity || 0), 0);
}

/** Increment specific batches (refund restore). allocations: [{batch, quantity}]. */
async function restoreBatches(allocations, session = null) {
  for (const a of allocations || []) {
    if (!a.batch || !(a.quantity > 0)) continue;
    const update = WarehouseBatch.updateOne({ _id: a.batch }, { $inc: { quantity: a.quantity } });
    if (session) update.session(session);
    await update;
  }
}

/**
 * Move `quantity` of a (sub, size) between warehouses FEFO: decrement source
 * batches and upsert matching (number + expiry) batches at the destination,
 * preserving expiry. Caller wraps this in a transaction and updates WarehouseStock.
 *
 * Destination valuation: an explicit `destUnitCost` prices NEW lots at the
 * transfer's effective landed cost and re-weights EXISTING twins via
 * `mergedUnitCost`; omitted keeps the historical behaviour of carrying the
 * source lot's cost over (no extra destination lookup).
 */
async function transferBatchesFefo(
  { tenantId, subProduct, size, fromWarehouse, toWarehouse, quantity, order = 'fefo', destUnitCost, removedUnitCost, captureSourceCost = false }, session = null
) {
  let query = WarehouseBatch.find({
    tenant: tenantId, warehouse: fromWarehouse, subProduct, size, quantity: { $gt: 0 }, quarantined: { $ne: true },
  });
  if (session) query = query.session(session);
  const srcBatches = await query.lean();

  const { allocations } = allocateFefo(srcBatches, quantity, { order });
  const byId = new Map(srcBatches.map((b) => [String(b._id), b]));
  const revalue = typeof destUnitCost === 'number';

  for (const a of allocations) {
    const src = byId.get(String(a.batch));
    const destFilter = {
      tenant: tenantId, warehouse: toWarehouse, subProduct, size, batchNumber: a.batchNumber,
    };

    let existing = null;
    if (revalue) {
      const destQuery = WarehouseBatch.findOne(destFilter);
      if (session) destQuery.session(session);
      existing = await destQuery;
    }
    const incomingCost =
      revalue ? destUnitCost : ((src && src.unitCost) || 0);
    const nextCost = existing
      ? mergedUnitCost(existing.quantity, existing.unitCost, a.quantity, incomingCost)
      : incomingCost;

    // removedUnitCost: the units leaving were blended in at this price (a
    // transfer being returned) — take it back out of the source lot's cost.
    const decUpdate = { $inc: { quantity: -a.quantity } };
    if (typeof removedUnitCost === 'number' && src) {
      const unblended = unblendedUnitCost(src.quantity, src.unitCost, a.quantity, removedUnitCost);
      if (unblended !== round2(Number(src.unitCost) || 0)) decUpdate.$set = { unitCost: unblended };
    }
    const dec = WarehouseBatch.updateOne({ _id: a.batch }, decUpdate);
    if (session) dec.session(session);
    await dec;

    // unitCost must live under exactly ONE operator per update: MongoDB throws
    // "Updating the path 'unitCost' would create a conflict" when $set and
    // $setOnInsert both target it. Fresh lots price via $setOnInsert; merged
    // twins re-value via $set only.
    const setOnInsert = {
      ...destFilter, product: src && src.product, expiryDate: a.expiryDate || null,
      receivedDate: new Date(),
    };
    if (!existing) setOnInsert.unitCost = nextCost;
    const update = {
      $inc: { quantity: a.quantity, initialQuantity: a.quantity },
      $setOnInsert: setOnInsert,
    };
    if (existing) update.$set = { unitCost: nextCost };
    const up = WarehouseBatch.findOneAndUpdate(destFilter, update, {
      new: true, upsert: true, setDefaultsOnInsert: true,
    });
    if (session) up.session(session);
    await up;
  }
  if (captureSourceCost) {
    return allocations.map(allocation => ({
      ...allocation,
      unitCost: byId.get(String(allocation.batch))?.unitCost,
    }));
  }
  return allocations;
}

/**
 * Quarantine every newly-expired lot for a tenant: flag it quarantined and carve
 * its quantity out of available stock via a WarehouseStock.reservedQuantity bump.
 * Idempotent — already-quarantined lots are skipped, so re-running never double-
 * counts. Returns the number of lots quarantined.
 */
async function quarantineExpiredBatches({ tenantId, now = new Date() }) {
  const WarehouseStock = require('../models/WarehouseStock');
  const expired = await WarehouseBatch.find({
    tenant: tenantId,
    quantity: { $gt: 0 },
    quarantined: { $ne: true },
    expiryDate: { $ne: null, $lte: now },
  });

  let quarantinedCount = 0;
  for (const b of expired) {
    b.quarantined = true;
    b.quarantinedAt = now;
    await b.save();
    await WarehouseStock.updateOne(
      { tenant: tenantId, warehouse: b.warehouse, subProduct: b.subProduct, size: b.size },
      { $inc: { reservedQuantity: b.quantity || 0 } }
    );
    quarantinedCount += 1;
  }
  return { quarantinedCount };
}

module.exports = {
  generateBatchNumber, receiveBatch, depleteBatchesFefo, restoreBatches, transferBatchesFefo,
  expiredQuantity, quarantineExpiredBatches, mergedUnitCost, unblendedUnitCost,
};
