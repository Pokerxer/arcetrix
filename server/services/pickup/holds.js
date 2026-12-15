'use strict';
// Stock holds on the branch warehouse (D8): reservedQuantity is bumped on
// confirm and converted to exactly one deduction in settlement. Every update
// is conditional so stock can never go negative or be double-counted.
const WarehouseStock = require('../../models/WarehouseStock');
const { PickupError } = require('./errors');

const unitsOf = (line) => line.quantity * (line.packQty || 1);

function groupUnits(items) {
  const by = new Map();
  for (const line of items) {
    const key = `${line.subProduct}:${line.size}`;
    const cur = by.get(key) || { subProduct: line.subProduct, size: line.size, units: 0 };
    cur.units += unitsOf(line);
    by.set(key, cur);
  }
  return [...by.values()].filter((g) => g.units > 0);
}

/** Place holds for every line, all-or-nothing (call inside a transaction). */
async function placeHolds(reservation, session) {
  for (const g of groupUnits(reservation.items)) {
    const r = await WarehouseStock.updateOne({
      tenant: reservation.tenant, warehouse: reservation.warehouse, subProduct: g.subProduct, size: g.size,
      $expr: { $gte: [{ $subtract: [{ $ifNull: ['$currentQuantity', 0] }, { $ifNull: ['$reservedQuantity', 0] }] }, g.units] },
    }, { $inc: { reservedQuantity: g.units } }, { session });
    if (r.modifiedCount !== 1) throw new PickupError(409, 'INSUFFICIENT_STOCK', 'Not enough stock at this shop to set the order aside.');
  }
}

/** Release `items` worth of held units (never below zero). */
async function releaseHolds(reservation, items, session) {
  for (const g of groupUnits(items)) {
    await WarehouseStock.updateOne({
      tenant: reservation.tenant, warehouse: reservation.warehouse, subProduct: g.subProduct, size: g.size,
      reservedQuantity: { $gte: g.units },
    }, { $inc: { reservedQuantity: -g.units } }, { session });
  }
}

/**
 * Convert holds into one deduction per line group. When the hold was already
 * released (late payment) it re-acquires from free stock. Returns movements
 * [{subProduct, size, units, before, after}]. Throws INSUFFICIENT_STOCK.
 */
async function consumeHolds(reservation, session) {
  const out = [];
  for (const g of groupUnits(reservation.items)) {
    const filter = { tenant: reservation.tenant, warehouse: reservation.warehouse, subProduct: g.subProduct, size: g.size };
    const held = reservation.holdState === 'held';
    const doc = await WarehouseStock.findOneAndUpdate(
      held
        ? { ...filter, reservedQuantity: { $gte: g.units }, currentQuantity: { $gte: g.units } }
        : { ...filter, $expr: { $gte: [{ $subtract: [{ $ifNull: ['$currentQuantity', 0] }, { $ifNull: ['$reservedQuantity', 0] }] }, g.units] } },
      { $inc: held ? { currentQuantity: -g.units, reservedQuantity: -g.units } : { currentQuantity: -g.units } },
      { session, returnDocument: 'after' },
    );
    if (!doc) throw new PickupError(409, 'INSUFFICIENT_STOCK', 'Stock for this pickup is no longer available.');
    out.push({ ...g, after: doc.currentQuantity, before: doc.currentQuantity + g.units });
  }
  return out;
}

module.exports = { placeHolds, releaseHolds, consumeHolds, groupUnits, unitsOf };
